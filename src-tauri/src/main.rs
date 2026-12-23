#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
// Skipped: file-system and dialog plugins. The page can only write to a file the user just picked.
use std::{fs::File, io::Write, sync::Mutex};
use tauri::{ipc::{InvokeBody, Request}, AppHandle, State};
use tauri_plugin_updater::UpdaterExt;

type Target = Mutex<Option<File>>;

#[tauri::command]
async fn pick(name: String, out: State<'_, Target>) -> Result<bool, String> {
    let ext = name.rsplit('.').next().unwrap_or("mp4").to_string();
    let Some(file) = rfd::AsyncFileDialog::new().set_file_name(&name).add_filter(ext.to_uppercase(), &[ext]).save_file().await else {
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

/// Returns the newer version, if any. With `install`, installs it and restarts.
#[tauri::command]
async fn update(app: AppHandle, install: bool) -> Result<Option<String>, String> {
    let text = |e: tauri_plugin_updater::Error| e.to_string();
    let Some(new) = app.updater().map_err(text)?.check().await.map_err(text)? else { return Ok(None) };
    if install {
        new.download_and_install(|_, _| {}, || {}).await.map_err(text)?;
        app.restart();
    }
    Ok(Some(new.version))
}

fn main() {
    tauri::Builder::default()
        // The window starts hidden, so nobody sees it white while the page loads
        .on_page_load(|view, load| {
            if load.event() == tauri::webview::PageLoadEvent::Finished {
                let _ = view.window().show();
            }
        })
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(Target::default())
        .invoke_handler(tauri::generate_handler![pick, write, update])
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
