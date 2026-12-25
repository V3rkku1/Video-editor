# Snip

A free video editor for Windows. No account, no watermark, no paid features. Your files stay on your computer.

## Download

Get `Snip-Installer.exe` from [Releases](https://github.com/V3rkku1/Video-editor/releases/latest). It is not code-signed, so Windows warns on first launch.

To try it without installing, open `ui/index.html` in Chrome or Edge.

## What it does

Two versions in one app. **Simple** has only what an easy edit needs. **Advanced** has everything below, laid out like DaVinci Resolve: pages for media, cutting, editing, effects, colour, sound and export. Switch at the top at any time; your project stays the same. The music maker has both versions too: in Simple you pick a style and get a whole song.

- **Edit**: trim, split, speed, crop, keyframes, transitions, multicam, several timelines, source viewer
- **Look**: colour nodes, wheels, curves and scopes, ready-made looks, effects, green screen, background removal
- **Text**: titles, captions, and automatic subtitles in about 100 languages, made on your device
- **Smart tools**: cut silence, follow objects, stabilise, edit by text
- **Game montage**: finds your kills in CS2 and Valorant and cuts to them
- **Music maker**: piano roll, mixer, 43 instruments, VST3 plug-ins
- **Sound**: a mixer for the tracks, loudness meter, noise removal
- **Export**: a queue, MP4 up to 4K 60 fps, GIF, sound, subtitles, with settings for YouTube, TikTok and Instagram

The AI helper is optional and off until you set it up. It sends only text, never video or sound.

## Build

Needs [Rust](https://rustup.rs) and Node. Linux also needs `libwebkit2gtk-4.1-dev` and `libasound2-dev`.

```sh
npx @tauri-apps/cli@2 dev      # run
npx @tauri-apps/cli@2 build    # installers
```

Every feature, limits, tests, licences and how to release: [GUIDE.md](GUIDE.md)
