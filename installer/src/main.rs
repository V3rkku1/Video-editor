#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
// A window of our own around the standard setup file, which does the copying, the uninstaller and the registry.
// Skipped: Mac and Linux, where a disk image and packages are the normal way.
use std::{fs, path::{Path, PathBuf}, process::Command, sync::Mutex};
use tauri::{AppHandle, Manager, State};

static SETUP: &[u8] = include_bytes!(env!("SNIP_SETUP"));
type Installed = Mutex<Option<PathBuf>>;

#[cfg(windows)]
fn quiet(c: &mut Command) -> &mut Command {
    std::os::windows::process::CommandExt::creation_flags(c, 0x0800_0000)
}

/// Where an earlier version is, or the usual place.
#[tauri::command]
fn folder(app: AppHandle) -> String {
    #[cfg(windows)]
    if let Ok(o) = quiet(Command::new("reg").args(["query", r"HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\Snip", "/v", "InstallLocation"])).output() {
        if let Some(old) = location(&String::from_utf8_lossy(&o.stdout)).filter(|p| p.is_dir()) {
            return old.display().to_string();
        }
    }
    app.path().local_data_dir().unwrap_or_default().join("Snip").display().to_string()
}

#[cfg(any(windows, test))]
fn location(reg: &str) -> Option<PathBuf> {
    let path = reg.split_once("REG_SZ")?.1.lines().next()?.trim().trim_matches('"');
    (!path.is_empty()).then(|| path.into())
}

/// The chosen folder. Snip gets a folder of its own, so its files do not mix with others.
#[tauri::command]
async fn browse() -> Option<String> {
    let dir = rfd::AsyncFileDialog::new().pick_folder().await?.path().to_path_buf();
    Some(own(dir).display().to_string())
}

fn own(dir: PathBuf) -> PathBuf {
    if dir.file_name().is_some_and(|n| n.eq_ignore_ascii_case("snip")) { dir } else { dir.join("Snip") }
}

#[tauri::command]
async fn install(app: AppHandle, dir: String, desktop: bool, done: State<'_, Installed>) -> Result<(), String> {
    let dir = own(dir.into());
    if !dir.is_absolute() || dir.to_string_lossy().contains(['"', '\n']) {
        return Err("That folder cannot be used.".into());
    }
    let setup = unpack().map_err(|e| format!("Could not unpack: {e}"))?;
    let result = run(&setup, &dir);
    let _ = fs::remove_dir_all(setup.parent().unwrap());
    result?;
    let exe = dir.join("snip.exe");
    if !exe.is_file() {
        return Err("The files did not arrive. A virus scanner may have stopped them.".into());
    }
    if !desktop {
        // the silent setup always makes one
        if let Ok(d) = app.path().desktop_dir() { let _ = fs::remove_file(d.join("Snip.lnk")); }
    }
    *done.lock().unwrap() = Some(exe);
    Ok(())
}

fn unpack() -> std::io::Result<PathBuf> {
    let dir = std::env::temp_dir().join(format!("snip-setup-{}", std::process::id()));
    // create_dir fails if someone else made it first
    fs::create_dir(&dir)?;
    let file = dir.join("setup.exe");
    fs::write(&file, SETUP)?;
    Ok(file)
}

fn run(setup: &Path, dir: &Path) -> Result<(), String> {
    let mut c = Command::new(setup);
    c.arg("/S");
    // NSIS wants /D last and without quotes, even when the path has spaces
    #[cfg(windows)]
    std::os::windows::process::CommandExt::raw_arg(&mut c, format!("/D={}", dir.display()));
    #[cfg(not(windows))]
    c.arg(format!("/D={}", dir.display()));
    let s = c.status().map_err(|e| format!("Could not start the setup: {e}"))?;
    if s.success() { Ok(()) } else { Err(format!("The setup stopped ({s}).")) }
}

#[tauri::command]
fn launch(app: AppHandle, done: State<Installed>) -> Result<(), String> {
    if let Some(exe) = done.lock().unwrap().as_ref() {
        Command::new(exe).spawn().map_err(|e| e.to_string())?;
    }
    app.exit(0);
    Ok(())
}

#[tauri::command]
fn quit(app: AppHandle) {
    app.exit(0)
}

fn main() {
    // Without WebView2 this window cannot open. The standard setup can, and it fetches WebView2.
    if tauri::webview_version().is_err() {
        if let Ok(setup) = unpack() {
            let _ = Command::new(&setup).status();
            let _ = fs::remove_dir_all(setup.parent().unwrap());
        }
        return;
    }
    tauri::Builder::default()
        // The window starts hidden, so nobody sees it white while the page loads
        .on_page_load(|view, load| {
            if load.event() == tauri::webview::PageLoadEvent::Finished {
                let _ = view.window().show();
            }
        })
        .manage(Installed::default())
        .invoke_handler(tauri::generate_handler![folder, browse, install, launch, quit])
        .run(tauri::generate_context!())
        .expect("could not start the installer");
}

#[test]
fn paths() {
    assert_eq!(location("\r\nHKEY\r\n    InstallLocation    REG_SZ    \"C:\\My Apps\\Snip\"\r\n\r\n"), Some("C:\\My Apps\\Snip".into()));
    assert_eq!(location("ERROR"), None);
    assert_eq!(own("/a/snip".into()), PathBuf::from("/a/snip"));
    assert_eq!(own("/a/Games".into()), PathBuf::from("/a/Games/Snip"));
}
