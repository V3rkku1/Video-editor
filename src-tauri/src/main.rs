#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
// Skipped: file-system and dialog plugins. The page can only write to a file the user just picked.
use std::{fs::File, io::Write, sync::Mutex};
use tauri::{ipc::{InvokeBody, Request}, State};

type Target = Mutex<Option<File>>;

#[tauri::command]
async fn pick(name: String, out: State<'_, Target>) -> Result<bool, String> {
    let ext = name.rsplit('.').next().unwrap_or("mp4").to_string();
    let Some(file) = rfd::AsyncFileDialog::new().set_file_name(&name).add_filter("Video", &[ext]).save_file().await else {
        return Ok(false);
    };
    *out.lock().unwrap() = Some(File::create(file.path()).map_err(|e| e.to_string())?);
    Ok(true)
}

/// Appends one chunk to the picked file. An empty chunk finishes it.
#[tauri::command]
async fn write(request: Request<'_>, out: State<'_, Target>) -> Result<(), String> {
    let InvokeBody::Raw(bytes) = request.body() else { return Err("expected bytes".into()) };
    append(&mut out.lock().unwrap(), bytes)
}

fn append(out: &mut Option<File>, bytes: &[u8]) -> Result<(), String> {
    let file = out.as_mut().ok_or("no file picked")?;
    if bytes.is_empty() {
        let done = file.sync_all().map_err(|e| e.to_string());
        *out = None;
        return done;
    }
    file.write_all(bytes).map_err(|e| e.to_string())
}

fn main() {
    tauri::Builder::default()
        .manage(Target::default())
        .invoke_handler(tauri::generate_handler![pick, write])
        .run(tauri::generate_context!())
        .expect("could not start Snip");
}

#[test]
fn appends_then_closes() {
    let path = std::env::temp_dir().join(format!("snip-{}", std::process::id()));
    let mut out = Some(File::create(&path).unwrap());
    for chunk in [&b"ab"[..], b"cd", b""] {
        append(&mut out, chunk).unwrap();
    }
    assert_eq!(std::fs::read(&path).unwrap(), b"abcd");
    assert!(append(&mut out, b"x").is_err());
    std::fs::remove_file(path).unwrap();
}
