//! VST3 instruments and effects. They run in a second Snip process, so a plugin that crashes cannot take the editor down.
//! Skipped: VST2 (its licence is closed), CLAP, and the Mac.
//! Both sides talk over a local socket. Request: number, length, body. Answer: number, 1 if fine, length, body.
//! A request body is a JSON object, its length first, and then bytes: the plugin's saved settings, or the sound an effect works on.
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    io::{Read, Write},
    net::{TcpListener, TcpStream},
    process::{Child, Command},
    sync::{mpsc, Arc, Mutex},
    time::{Duration, Instant},
};

pub const FLAG: &str = "--plugins";
const RATE: f64 = 48000.0;
const BLOCK: usize = 512;
type Answer = Result<Vec<u8>, String>;
type Waiting = Arc<Mutex<Option<HashMap<u32, mpsc::Sender<Answer>>>>>;

fn read_u32(s: &mut TcpStream) -> std::io::Result<usize> {
    let mut b = [0; 4];
    s.read_exact(&mut b)?;
    Ok(u32::from_le_bytes(b) as usize)
}

fn read_body(s: &mut TcpStream) -> std::io::Result<Vec<u8>> {
    let mut body = vec![0; read_u32(s)?];
    s.read_exact(&mut body)?;
    Ok(body)
}

// ---- The editor's side

struct Link {
    child: Child,
    out: TcpStream,
    waiting: Waiting,
    count: u32,
}

impl Drop for Link {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

#[derive(Default)]
pub struct Plugins(Mutex<Option<Link>>);

fn start() -> Result<Link, String> {
    let text = |e: std::io::Error| e.to_string();
    let door = TcpListener::bind("127.0.0.1:0").map_err(text)?;
    door.set_nonblocking(true).map_err(text)?;
    // Only the process that knows this word may answer: any program on this computer can reach the port
    let word: String = (0..4)
        .map(|_| std::hash::BuildHasher::hash_one(&std::collections::hash_map::RandomState::new(), 1))
        .map(|n: u64| format!("{n:016x}"))
        .collect();
    let mut run = Command::new(std::env::current_exe().map_err(text)?);
    let port = door.local_addr().map_err(text)?.port().to_string();
    #[cfg(not(test))]
    run.arg(FLAG).arg(port);
    #[cfg(test)]
    run.args(["plugins::helper_process", "--exact", "--nocapture"]).env("SNIP_PORT", port);
    let mut child = run
        .env("SNIP_WORD", &word)
        .spawn()
        .map_err(text)?;
    let late = Instant::now() + Duration::from_secs(20);
    let mut out = loop {
        if let Ok((mut s, _)) = door.accept() {
            let mut said = vec![0; word.len()];
            s.set_nonblocking(false).map_err(text)?;
            s.set_read_timeout(Some(Duration::from_secs(2))).map_err(text)?;
            if s.read_exact(&mut said).is_ok() && said == word.as_bytes() {
                s.set_read_timeout(None).map_err(text)?;
                break s;
            }
        }
        if Instant::now() > late || child.try_wait().map_err(text)?.is_some() {
            let _ = child.kill();
            return Err("the plugin helper did not start".into());
        }
        std::thread::sleep(Duration::from_millis(10));
    };
    let _ = out.set_nodelay(true);
    let waiting: Waiting = Arc::new(Mutex::new(Some(HashMap::new())));
    let (mut from, open) = (out.try_clone().map_err(text)?, waiting.clone());
    std::thread::spawn(move || {
        let mut next = || -> std::io::Result<()> {
            let n = read_u32(&mut from)? as u32;
            let mut ok = [0];
            from.read_exact(&mut ok)?;
            let body = read_body(&mut from)?;
            if let Some(to) = open.lock().unwrap().as_mut().and_then(|w| w.remove(&n)) {
                let _ = to.send(if ok[0] == 1 { Ok(body) } else { Err(String::from_utf8_lossy(&body).into()) });
            }
            Ok(())
        };
        while next().is_ok() {}
        *open.lock().unwrap() = None; // everyone who still waits gets an error
    });
    out.flush().map_err(text)?;
    Ok(Link { child, out, waiting, count: 0 })
}

impl Plugins {
    pub fn ask(&self, body: &[u8]) -> Answer {
        let gone = || "the plugin stopped working".to_string();
        let answer = {
            let mut slot = self.0.lock().unwrap();
            if slot.as_ref().is_none_or(|l| l.waiting.lock().unwrap().is_none()) {
                *slot = None;
                *slot = Some(start()?);
            }
            let link = slot.as_mut().unwrap();
            link.count = link.count.wrapping_add(1);
            let (to, answer) = mpsc::channel();
            link.waiting.lock().unwrap().as_mut().ok_or_else(gone)?.insert(link.count, to);
            let mut head = link.count.to_le_bytes().to_vec();
            head.extend((body.len() as u32).to_le_bytes());
            link.out.write_all(&head).and_then(|_| link.out.write_all(body)).map_err(|_| gone())?;
            #[cfg(windows)]
            unsafe {
                // Lets the plugin's window come to the front
                windows_sys::Win32::UI::WindowsAndMessaging::AllowSetForegroundWindow(link.child.id());
            }
            answer
        };
        answer.recv().map_err(|_| gone())?
    }
}

// ---- The helper's side

#[cfg(target_os = "macos")]
pub fn helper(_: &str) {}

#[cfg(not(target_os = "macos"))]
pub use side::helper;

#[cfg(not(target_os = "macos"))]
mod side {
    use super::*;
    use std::path::PathBuf;
    use vst3_host::{
        audio::AudioBuffers,
        discovery::{read_module_info, scan_directories, scan_standard_paths},
        midi::{MidiChannel, MidiEvent},
        plugin::ProcessMode,
        AudioHandle, Plugin, PluginWindow, Vst3Host,
    };

    /// One channel of the song
    struct Slot {
        name: String,
        effect: bool,
        settings: Vec<u8>,
        // The one you hear while you play and whose window you see. Fields drop in this order: window, sound, plugin
        window: Option<PluginWindow>,
        sound: Option<AudioHandle>,
        live: Option<Arc<Mutex<Plugin>>>,
        // The one that renders the song, with the settings it was given
        render: Option<(Plugin, Vec<u8>)>,
        /// The knob that was moved last in the window
        moved: Option<u32>,
    }

    /// A knob that follows a line while the song renders: points of second and value, and the value it had last
    struct Ride {
        knob: u32,
        line: Vec<(f64, f64)>,
        now: f64,
    }

    impl Ride {
        fn at(&self, second: f64) -> f64 {
            let i = self.line.partition_point(|p| p.0 <= second);
            match (i.checked_sub(1).map(|i| self.line[i]), self.line.get(i)) {
                (Some(a), Some(b)) => a.1 + (b.1 - a.1) * (second - a.0) / (b.0 - a.0),
                (Some(p), None) | (None, Some(&p)) => p.1,
                (None, None) => 0.0,
            }
        }
    }

    struct Job {
        n: u32,
        id: String,
        at: usize,
        frames: usize,
        quiet: usize,
        next: usize,
        events: Vec<(usize, MidiEvent)>,
        rides: Vec<Ride>,
        /// What an effect works on: 32-bit floats, left and right in turn
        sound: Vec<u8>,
        /// Frames an effect answers late. They are cut off, or the track would drag behind the song
        late: usize,
        out: Vec<u8>,
    }

    fn installed() -> Vec<PathBuf> {
        #[allow(unused_mut)] // only Windows adds to it
        let mut dirs = scan_standard_paths();
        // The per-user folder on Windows, which the library does not know
        #[cfg(windows)]
        dirs.extend(std::env::var_os("LOCALAPPDATA").map(|d| PathBuf::from(d).join("Programs/Common/VST3")));
        scan_directories(&dirs).unwrap_or_default()
    }

    fn stem(p: &std::path::Path) -> String {
        p.file_stem().unwrap_or_default().to_string_lossy().into()
    }

    /// Channels an effect listens to
    fn inputs(p: &Plugin) -> usize {
        p.audio_bus_layout().map_or(0, |l| l.inputs.iter().map(|b| b.channel_count).sum())
    }

    /// Only by name and only from the plugin folders: a project file from someone else must not be able to load any file it likes
    fn load(name: &str, effect: bool, rate: f64) -> Result<Plugin, String> {
        let path = installed().into_iter().find(|p| stem(p) == name).ok_or(format!("{name} is not installed"))?;
        let mut host = Vst3Host::builder().sample_rate(rate).block_size(BLOCK).build().map_err(|e| e.to_string())?;
        let plugin = host.load_plugin(&path).map_err(|e| format!("{name} did not load: {e}"))?;
        if plugin.output_channel_count() == 0 || (if effect { inputs(&plugin) == 0 } else { !plugin.info().has_midi_input }) {
            return Err(format!("{name} is {}", if effect { "not an effect" } else { "an effect. Add it to an instrument instead" }));
        }
        Ok(plugin)
    }

    fn device_rate() -> f64 {
        use cpal::traits::{DeviceTrait, HostTrait};
        cpal::default_host().default_output_device().and_then(|d| d.default_output_config().ok()).map_or(RATE, |c| c.sample_rate() as f64)
    }

    fn note(on: bool, p: u8, v: f64) -> MidiEvent {
        let (channel, note) = (MidiChannel::Ch1, p.min(127));
        if on {
            MidiEvent::NoteOn { channel, note, velocity: (v * 127.0).clamp(1.0, 127.0) as u8 }
        } else {
            MidiEvent::NoteOff { channel, note, velocity: 0 }
        }
    }

    impl Slot {
        fn live(&mut self) -> Result<Arc<Mutex<Plugin>>, String> {
            if let Some(p) = &self.live {
                return Ok(p.clone());
            }
            let rate = device_rate();
            let ready = |settings: &[u8]| -> Result<Plugin, String> {
                let mut p = load(&self.name, self.effect, rate)?;
                if !settings.is_empty() {
                    p.load_state(settings).map_err(|e| e.to_string())?;
                }
                Ok(p)
            };
            let host = Vst3Host::builder().sample_rate(rate).block_size(BLOCK).build().map_err(|e| e.to_string())?;
            // Without a sound device the window and the song still work
            let live = match host.play(ready(&self.settings)?) {
                Ok(sound) => {
                    let p = sound.plugin();
                    self.sound = Some(sound);
                    p
                }
                Err(_) => Arc::new(Mutex::new(ready(&self.settings)?)),
            };
            self.live = Some(live.clone());
            Ok(live)
        }

        fn refresh(&mut self) {
            if let Some(Ok(now)) = self.live.as_ref().map(|p| p.lock().unwrap_or_else(|p| p.into_inner()).save_state()) {
                self.settings = now;
            }
        }
    }

    fn begin(n: u32, id: &str, q: &Value, sound: &[u8], slot: &mut Slot) -> Result<Job, String> {
        slot.refresh();
        let text = |e: vst3_host::Error| e.to_string();
        if slot.render.is_none() {
            let mut p = load(&slot.name, slot.effect, RATE)?;
            let _ = p.set_process_mode(ProcessMode::Offline);
            slot.render = Some((p, vec![]));
        }
        let (plugin, had) = slot.render.as_mut().unwrap();
        if *had != slot.settings {
            plugin.load_state(&slot.settings).map_err(text)?;
            *had = slot.settings.clone();
        }
        let num = |v: &Value| v.as_f64().unwrap_or(0.0).max(0.0);
        // shortcut: an hour at most, raise it when songs get longer
        let frame = |s: f64| (s.min(3600.0) * RATE) as usize;
        plugin.set_tempo(num(&q["bpm"]).clamp(20.0, 400.0)).map_err(text)?;
        let _ = plugin.set_playing(true);
        plugin.start_processing().map_err(text)?;
        let late = plugin.latency_samples() as usize;
        let mut events = vec![];
        for x in q["notes"].as_array().into_iter().flatten() {
            let (at, len, p, v) = (num(&x[0]), num(&x[1]), num(&x[2]) as u8, num(&x[3]));
            events.push((frame(at), note(true, p, v)));
            events.push((frame(at + len).max(frame(at) + 1), note(false, p, v)));
        }
        // An ending note comes before one that starts at the same moment, or the new one would be cut off
        events.sort_by_key(|(at, e)| (*at, matches!(e, MidiEvent::NoteOn { .. })));
        let line = |l: &Value| -> Vec<(f64, f64)> { l.as_array().into_iter().flatten().map(|p| (num(&p[0]), num(&p[1]).min(1.0))).collect() };
        let ride = |x: &Value| Some(Ride { knob: u32::try_from(x[0].as_u64()?).ok()?, line: line(&x[1]), now: -1.0 });
        let rides = q["auto"].as_array().into_iter().flatten().filter_map(ride).filter(|r| !r.line.is_empty()).collect();
        Ok(Job { n, id: id.into(), at: 0, frames: frame(num(&q["len"])), quiet: 0, next: 0, events, rides, sound: sound.into(), late: if slot.effect { late } else { 0 }, out: vec![] })
    }

    /// Renders for a few milliseconds, so the windows keep moving. True when it is done
    fn go_on(job: &mut Job, plugin: &mut Plugin) -> Result<bool, String> {
        let from = Instant::now();
        let channels = plugin.output_channel_count().max(1);
        let mut b = AudioBuffers::new(inputs(plugin), channels, BLOCK, RATE);
        while from.elapsed() < Duration::from_millis(12) {
            while let Some((at, e)) = job.events.get(job.next).filter(|(at, _)| *at < job.at + BLOCK) {
                plugin.send_midi_event_at(*e, at.saturating_sub(job.at) as i32).map_err(|e| e.to_string())?;
                job.next += 1;
            }
            // Once per block, which is every 11 ms. A knob this version of the plugin does not have is left out
            for r in &mut job.rides {
                let v = r.at(job.at as f64 / RATE);
                if (v - r.now).abs() > 1e-5 {
                    let _ = plugin.set_parameter_at(r.knob, v, 0);
                    r.now = v;
                }
            }
            b.clear();
            for (i, two) in job.sound.chunks_exact(8).skip(job.at).take(BLOCK).enumerate() {
                let s = [0, 4].map(|k| f32::from_le_bytes(two[k..k + 4].try_into().unwrap()));
                match &mut b.inputs[..] {
                    [one] => one[i] = (s[0] + s[1]) / 2.0,
                    [l, r, ..] => (l[i], r[i]) = (s[0], s[1]),
                    [] => {}
                }
            }
            plugin.process_audio(&mut b).map_err(|e| e.to_string())?;
            let (l, r) = (&b.outputs[0], &b.outputs[channels.min(2) - 1]);
            let mut top = 0f32;
            for (l, r) in l.iter().zip(r) {
                for s in [l, r] {
                    let s = if s.is_finite() { *s } else { 0.0 };
                    top = top.max(s.abs());
                    job.out.extend(s.to_le_bytes());
                }
            }
            job.at += BLOCK;
            job.quiet = if top < 1e-4 { job.quiet + BLOCK } else { 0 };
            // The last notes ring out, for ten seconds at most
            let tail = job.at.saturating_sub(job.frames);
            if job.at >= job.frames && job.next == job.events.len() && (job.quiet > 12000 || tail > RATE as usize * 10) {
                plugin.stop_processing().map_err(|e| e.to_string())?;
                job.out.drain(..(job.late * 8).min(job.out.len()));
                return Ok(true);
            }
        }
        Ok(false)
    }

    fn pump() {
        #[cfg(windows)]
        unsafe {
            use windows_sys::Win32::UI::WindowsAndMessaging::{DispatchMessageW, PeekMessageW, TranslateMessage, PM_REMOVE};
            let mut m = std::mem::zeroed();
            while PeekMessageW(&mut m, std::ptr::null_mut(), 0, 0, PM_REMOVE) != 0 {
                TranslateMessage(&m);
                DispatchMessageW(&m);
            }
        }
    }

    pub fn helper(port: &str) {
        let Ok(mut out) = TcpStream::connect(format!("127.0.0.1:{port}")) else { return };
        let _ = out.set_nodelay(true);
        if out.write_all(std::env::var("SNIP_WORD").unwrap_or_default().as_bytes()).is_err() {
            return;
        }
        let Ok(mut from) = out.try_clone() else { return };
        #[cfg(windows)]
        unsafe {
            windows_sys::Win32::System::Ole::OleInitialize(std::ptr::null());
        }
        let (to, asked) = mpsc::channel();
        std::thread::spawn(move || {
            while let Ok(n) = read_u32(&mut from) {
                let Ok(body) = read_body(&mut from) else { break };
                if to.send((n as u32, body)).is_err() {
                    break;
                }
            }
            std::process::exit(0) // Snip was closed. Plugins may hang when they are unloaded, so do not wait for that
        });
        let mut slots: HashMap<String, Slot> = HashMap::new();
        let mut jobs: std::collections::VecDeque<Job> = Default::default();
        let mut say = |n: u32, a: Answer| {
            let (ok, body) = a.map_or_else(|e| (0, e.into_bytes()), |b| (1, b));
            let mut all = n.to_le_bytes().to_vec();
            all.push(ok);
            all.extend((body.len() as u32).to_le_bytes());
            all.extend(body);
            if out.write_all(&all).is_err() {
                std::process::exit(0)
            }
        };
        loop {
            let wait = if jobs.is_empty() { Duration::from_millis(8) } else { Duration::ZERO };
            if let Ok((n, body)) = asked.recv_timeout(wait) {
                // A render starts when the one before it is done: they may share a plugin
                match answer(&body, &mut slots, &jobs) {
                    Ok(Some(b)) => say(n, Ok(b)),
                    Err(e) => say(n, Err(e)),
                    Ok(None) => match queue(n, &body, &mut slots) {
                        Ok(j) => jobs.push_back(j),
                        Err(e) => say(n, Err(e)),
                    },
                }
            }
            if let Some(job) = jobs.front_mut() {
                let done = match slots.get_mut(&job.id).and_then(|s| s.render.as_mut()) {
                    Some((p, _)) => go_on(job, p),
                    None => Err("the channel is gone".into()),
                };
                if !matches!(done, Ok(false)) {
                    let job = jobs.pop_front().unwrap();
                    if let Some(s) = slots.get_mut(&job.id) {
                        // The lines moved its knobs: the next round loads the settings again, or a new plugin when there are none
                        if done.is_err() || !job.rides.is_empty() && s.settings.is_empty() {
                            s.render = None;
                        } else if let Some((_, had)) = s.render.as_mut().filter(|_| !job.rides.is_empty()) {
                            had.clear();
                        }
                    }
                    say(job.n, done.map(|_| job.out));
                }
            }
            for s in slots.values_mut() {
                if let Some(w) = &s.window {
                    let _ = w.service_platform_events();
                    if w.closed_by_user() {
                        s.window = None;
                    }
                }
                if let Some(p) = &s.live {
                    if let Ok(mut p) = p.try_lock() {
                        p.service_run_loop();
                        s.moved = p.take_parameter_edits().last().map(|e| e.id).or(s.moved);
                    }
                }
            }
            pump();
        }
    }

    fn parts(body: &[u8]) -> Option<(Value, &[u8])> {
        let len = u32::from_le_bytes(body.get(..4)?.try_into().ok()?) as usize;
        Some((serde_json::from_slice(body.get(4..4 + len)?).ok()?, &body[4 + len..]))
    }

    fn queue(n: u32, body: &[u8], slots: &mut HashMap<String, Slot>) -> Result<Job, String> {
        let (q, sound) = parts(body).ok_or("bad request")?;
        let id = q["id"].as_str().unwrap_or_default();
        begin(n, id, &q, sound, slots.get_mut(id).ok_or("load the plugin first")?)
    }

    /// Answers at once, or None for a render, which takes a while
    fn answer(body: &[u8], slots: &mut HashMap<String, Slot>, jobs: &std::collections::VecDeque<Job>) -> Result<Option<Vec<u8>>, String> {
        let (q, settings) = parts(body).ok_or("bad request")?;
        let id = q["id"].as_str().unwrap_or_default().to_string();
        match q["do"].as_str().unwrap_or_default() {
            "list" => {
                // [name, instrument, effect]. Older plugins do not say what they are until they are loaded, so they are listed as both
                let kind = |p: &PathBuf| {
                    let classes = read_module_info(p).ok().flatten().map(|m| m.classes).unwrap_or_default();
                    let has = |k: &str| classes.iter().any(|c| c.sub_categories.iter().any(|s| s == k));
                    let known = has("Instrument") || has("Fx");
                    (stem(p), !known || has("Instrument"), !known || has("Fx"))
                };
                let mut names: Vec<_> = installed().iter().map(kind).collect();
                names.sort_by_key(|n| n.0.to_lowercase());
                names.dedup_by(|a, b| a.0 == b.0);
                return Ok(Some(json!(names).to_string().into_bytes()));
            }
            "drop" => slots.clear(),
            "load" => {
                let name = q["name"].as_str().unwrap_or_default().to_string();
                let open = slots.remove(&id).is_some_and(|s| s.window.is_some());
                let mut s = Slot { name, effect: q["effect"] == true, settings: settings.to_vec(), window: None, sound: None, live: None, render: None, moved: None };
                let live = s.live()?;
                if open {
                    s.window = Some(show(live)?);
                }
                slots.insert(id, s);
            }
            what => {
                let s = slots.get_mut(&id).ok_or("load the plugin first")?;
                match what {
                    "render" if jobs.iter().any(|j| j.id == id) => return Err("busy".into()),
                    "render" => return Ok(None),
                    "note" => {
                        s.live()?;
                        if let Some(h) = &s.sound {
                            h.send_midi(note(q["on"] == true, q["p"].as_u64().unwrap_or(60) as u8, q["v"].as_f64().unwrap_or(0.8)));
                        }
                    }
                    "show" => s.window = Some(show(s.live()?)?),
                    // The knobs a line can move, as [number, name, value], and the one that was moved last
                    "knobs" => {
                        let live = s.live()?;
                        let all = live.lock().unwrap_or_else(|p| p.into_inner()).get_parameters().map_err(|e| e.to_string())?;
                        // Many plugins hide a knob for every MIDI controller in here, thousands of them
                        const HIDDEN: u32 = 1 << 4;
                        let list: Vec<_> = all.iter().filter(|k| k.can_automate && !k.is_read_only && k.flags & HIDDEN == 0 && !k.name.trim().is_empty()).take(4000).map(|k| (k.id, k.name.trim(), k.value)).collect();
                        return Ok(Some(json!({ "moved": s.moved, "list": list }).to_string().into_bytes()));
                    }
                    // First byte: is the window open. Then the settings
                    "state" => {
                        s.refresh();
                        let mut b = vec![s.window.is_some() as u8];
                        b.extend(&s.settings);
                        return Ok(Some(b));
                    }
                    _ => return Err("bad request".into()),
                }
            }
        }
        Ok(Some(vec![]))
    }

    fn show(plugin: Arc<Mutex<Plugin>>) -> Result<PluginWindow, String> {
        let mut w = PluginWindow::new(plugin);
        w.open().map_err(|e| e.to_string())?;
        #[cfg(windows)]
        unsafe {
            use windows_sys::Win32::UI::{Input::KeyboardAndMouse::GetActiveWindow, WindowsAndMessaging::SetForegroundWindow};
            SetForegroundWindow(GetActiveWindow());
        }
        Ok(w)
    }
}

/// Not a test of its own: the test program starts itself again with this one as the helper
#[cfg(test)]
#[test]
fn helper_process() {
    if let Ok(port) = std::env::var("SNIP_PORT") {
        helper(&port);
    }
}

/// Loads a real plugin: SNIP_PLUGIN names it. Run: SNIP_PLUGIN=Kars cargo test
#[cfg(not(target_os = "macos"))]
#[test]
fn plays_a_real_plugin() {
    let Ok(name) = std::env::var("SNIP_PLUGIN") else { return };
    let door = Plugins::default();
    let ask = |q: Value, settings: &[u8]| {
        let q = q.to_string();
        door.ask(&[&(q.len() as u32).to_le_bytes(), q.as_bytes(), settings].concat())
    };
    let names: Vec<(String, bool, bool)> = serde_json::from_slice(&ask(json!({"do":"list"}), &[]).unwrap()).unwrap();
    assert!(names.iter().any(|n| n.0 == name), "{names:?}");
    assert!(ask(json!({"do":"load","id":"a","name":"../x"}), &[]).unwrap_err().contains("not installed"));
    ask(json!({"do":"load","id":"a","name":name}), &[]).unwrap();
    let render = |notes: Value| -> Vec<f32> {
        let b = ask(json!({"do":"render","id":"a","bpm":120,"len":2,"notes":notes}), &[]).unwrap();
        b.chunks_exact(4).map(|c| f32::from_le_bytes(c.try_into().unwrap())).collect()
    };
    let top = |s: &[f32]| s.iter().fold(0f32, |a, b| a.max(b.abs()));
    let one = render(json!([[1.0, 0.5, 57, 0.9]]));
    assert!(one.len() >= 96000 * 2 && top(&one[..95000]) < 0.001, "silent before the note");
    assert!(top(&one[96000..]) > 0.01, "sounds after it");
    assert!(top(&render(json!([]))) < 0.001, "nothing left over");
    // A knob that follows a line changes the sound, and the next round starts from the saved settings again
    let knobs: Value = serde_json::from_slice(&ask(json!({"do":"knobs","id":"a"}), &[]).unwrap()).unwrap();
    assert!(knobs["moved"].is_null());
    let ride = |auto: Value| -> Vec<f32> {
        let b = ask(json!({"do":"render","id":"a","bpm":120,"len":2,"notes":[[0.0, 1.8, 57, 0.9]],"auto":auto}), &[]).unwrap();
        b.chunks_exact(4).map(|c| f32::from_le_bytes(c.try_into().unwrap())).collect()
    };
    // Peaks of the first and the second half, since some plugins sound a little different every time
    let halves = |s: Vec<f32>| [top(&s[..88000]), top(&s[96000..180000])];
    let near = |a: f32, b: f32| (a - b).abs() < 0.3 * b;
    let still = halves(ride(json!([])));
    let list = knobs["list"].as_array().unwrap();
    let moves = list.iter().take(12).any(|k| {
        let now = k[2].as_f64().unwrap();
        [0.0, 1.0].iter().any(|to| {
            let [a, b] = halves(ride(json!([[k[0], [[0.0, now], [0.95, now], [1.0, to]]]])));
            near(a, still[0]) && !near(b, still[1])
        })
    });
    assert!(moves, "no knob does anything: {knobs}");
    let after = halves(ride(json!([])));
    assert!(near(after[0], still[0]) && near(after[1], still[1]), "the settings are back: {after:?} {still:?}");
    let state = ask(json!({"do":"state","id":"a"}), &[]).unwrap();
    assert!(state[0] == 0 && state.len() > 1);
    ask(json!({"do":"load","id":"b","name":name}), &state[1..]).unwrap();
    ask(json!({"do":"note","id":"b","p":60,"v":0.8,"on":true}), &[]).unwrap();
    if let Ok(name) = std::env::var("SNIP_EFFECT") {
        assert!(ask(json!({"do":"load","id":"x","name":name}), &[]).unwrap_err().contains("is an effect"));
        ask(json!({"do":"load","id":"x","name":name,"effect":true}), &[]).unwrap();
        // Half a second of a tone, then silence: the effect answers in step with it and leaves nothing for the next round
        let tone: Vec<u8> = (0..24000).flat_map(|i| [(i as f32 * 0.05).sin() * 0.5; 2]).flat_map(f32::to_le_bytes).collect();
        let run = |sound: &[u8]| -> Vec<f32> {
            let b = ask(json!({"do":"render","id":"x","bpm":120,"len":1}), sound).unwrap();
            b.chunks_exact(4).map(|c| f32::from_le_bytes(c.try_into().unwrap())).collect()
        };
        let wet = run(&tone);
        assert!(wet.len() >= 96000 && top(&wet[..24000]) > 0.05, "sound comes through: {}", top(&wet));
        assert!(top(&run(&[])) < 0.001, "silence stays silent");
    }
    ask(json!({"do":"drop"}), &[]).unwrap();
    assert!(ask(json!({"do":"state","id":"a"}), &[]).is_err());
}
