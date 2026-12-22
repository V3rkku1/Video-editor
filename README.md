# Snip

A small video editor. Rust desktop app (Tauri) with the editor in `ui/index.html`. No account, no watermark, no paid features. Files stay on your computer.

**Get the app:** download the `.dmg` (Mac), `-setup.exe` (Windows), `.deb` or `.AppImage` (Linux) from Releases. Pushing a `v*` tag builds and publishes them. The builds are not code-signed, so macOS and Windows warn on first launch.

**Try it without the app:** open `ui/index.html` in Chrome or Edge.

**Features:** five lanes, trim, split, snapping, undo, autosave. Twelve transitions for entering and leaving (overlap two clips on a lane to join them). Movement such as slow zoom, drift, shake, pulse and spin. Motion blur for moving clips and titles, and for motion inside footage. Titles, colour controls and looks, glow, grain, glitch and other effects, green screen, blend modes, speed with pitch kept, volume and fades. Wide, vertical, square and portrait. MP4 export up to 4K 60 fps.

**Limits:** the finished file is held in memory before saving, so very long 4K exports can fail. MP4 uses H.264 when the system can encode it, otherwise HEVC, AV1 or VP9.

`ui/lib` holds [Mediabunny](https://mediabunny.dev) 1.66.8 and its AAC encoder, unmodified (MPL-2.0; the encoder contains FFmpeg code under LGPL 2.1).

## Develop

    npx @tauri-apps/cli@2 dev      # run the app (Linux needs libwebkit2gtk-4.1-dev)
    npx @tauri-apps/cli@2 build    # installers
    cd src-tauri && cargo test     # file writer
    node test.js                   # editor, needs playwright and ffmpeg
