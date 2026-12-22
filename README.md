# Snip

A small video editor. Rust desktop app (Tauri) with the editor in one file, `ui/index.html`. No account, no watermark, no paid features. Files stay on your computer.

**Get the app:** download the `.dmg` (Mac) or `-setup.exe` (Windows) from Releases. Pushing a `v*` tag builds and publishes them. The builds are not code-signed, so macOS and Windows warn on first launch.

**Try it without the app:** open `ui/index.html` in Chrome or Edge.

**Features:** five lanes, trim, split, snapping, undo, crossfade/slide/rise/wipe/zoom transitions (overlap two clips), titles, colour controls and looks, green screen, speed, volume, fades, blend modes, slow zoom and drift, wide/vertical/square/portrait, autosave, export up to 4K 60 fps.

**Limits:** export runs in real time. MP4 or WebM depends on the system's web engine. No Linux app: its web engine (WebKitGTK) writes corrupt MP4 files, so use a browser there.

## Develop

    npx @tauri-apps/cli@2 dev      # run the app (Linux needs libwebkit2gtk-4.1-dev)
    npx @tauri-apps/cli@2 build    # installers
    cd src-tauri && cargo test     # file writer
    node test.js                   # editor, needs playwright and ffmpeg
