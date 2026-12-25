# Snip: full guide

A small video editor. Rust desktop app (Tauri) with the editor in `ui/index.html`. No account, no watermark, no paid features. Files stay on your computer.

**Get the app:** download `Snip-Installer.exe` (Windows) from Releases. Pushing a `v*` tag builds and publishes it. It is not code-signed, so Windows warns on first launch. There are no ready Mac or Linux builds; build those yourself, see Develop.

**Try it without the app:** open `ui/index.html` in Chrome or Edge.

**Features**

- Two versions in one app, with a switch at the top (on a phone under File, Settings). **Simple** shows only what an easy edit needs: add media, split, delete, text, sound, looks and transitions, size, crop, speed, volume, basic colour, templates, game montage, export. **Advanced** shows everything below. Projects and songs are the same in both and nothing is lost when you switch. In the Advanced music maker the way back is View > Simple version. New users start in Simple
- Advanced is laid out like DaVinci Resolve, in Snip's own colours: seven pages at the bottom (Media, Cut, Edit, Effects, Colour, Sound, Export; Shift+2 to Shift+8). Each page shows only the panels its job needs and remembers which side panels you closed
- Media page: look at a file on its own, mark the part you need (I and O), put files in folders, write notes, mark good takes, search and sort
- Source viewer beside the timeline: insert (F9), overwrite (F10), replace (F11), on top (F12), at the end (Shift+F12), swap in (Shift+F10) and fit to fill (Shift+F11). F shows the frame under the playhead in it
- Several timelines in one project, as tabs. Many clips can be made into one clip that you open again with a double-click, and a timeline can be a clip in another one
- Trim (T): the clips after it follow, a cut moves without moving anything else, a clip shows other footage, or slides with Alt. Blade (B) and select (A). J, K and L play backwards, stop and play, faster with each press
- Tracks: names, lock, solo, on and off, order, a colour for each clip. Markers with a note and a colour, and an index of all clips and markers
- Colour page: node graph with small pictures, all clips in a row, four wheels with light, curves (also hue, strength and brightness over the hue), red-green-blue mixer, scopes. A node works on the whole picture, a circle, rectangle, straight edge, drawn shape or person, and on one colour picked from the picture; shapes follow an object. Stills keep colours for other clips and compare them with a line you drag. Colours are saved as a `.cube` table
- Effects page: everything that happens to a clip, step by step from left to right. Particles: snow, rain, confetti, sparks, bubbles, dust
- Sound page: a mixer with three-band EQ, gate, compressor, pan and volume for each track, a main limiter, and loudness in LUFS
- Export page: a queue of jobs with their own settings, every clip as its own file, timecode on the picture, a choice of codec, and an edit list (EDL) for other editors
- Not there, compared with DaVinci Resolve: camera RAW, Dolby Vision, OpenFX plug-ins, control panels, 3D compositing, colour in more than 8 bits, the colour warper, automation of track volume, shared project databases, FCPXML files, and shortcuts you set yourself
- Project manager: all your projects with a picture, search, rename, duplicate, delete, save as a file. A new project is a video, a short vertical video, a game montage or music
- Music projects open the music maker straight away; the finished song goes into any video project. Copied clips can be pasted into another project
- Edit: trim, split, multi-select, select everything after a clip, copy and paste, snapping, markers (also as YouTube chapters), extra lanes, undo, autosave, project files
- Clips: crop, flip, turn, speed with pitch kept, reverse, freeze frame, zoom in on a point, replace with another file, detach sound, green screen, blend modes
- Motion: keyframes, 39 transitions, movement presets, motion blur for clips and for motion inside footage
- Add: titles with styles and typing, shapes, voice recording, SRT and VTT subtitles
- Look: colour controls, 20 ready-made looks and 46 effects in six groups (light, blur, bend, art, old and broken, clean up), among them light rays, lens flare, lens blur, swirl, painting, pencil sketch, old film, smooth skin, noise and haze removal; dark, light or system theme
- Point at a look, effect, transition, title or kill effect to see it on your own picture before you add it; every tool explains itself when you point at it
- Settings page: theme, any accent colour, compact or roomy spacing, timeline row height, side panels swapped or resized by dragging, names on the buttons on or off, picture quality while playing (automatic, full, half), help, defaults, storage; rarely used controls stay folded until you need them
- Library with live previews: titles, word-by-word captions, stickers, shapes, progress bar, looks, effects, transitions
- Automatic subtitles in about 100 languages, made on your device. The speech model (77 or 249 MB) downloads once from Hugging Face; the bigger one is for the desktop app only; your video is never sent anywhere
- On the timeline by hand: drag the line on a clip for its volume and the dots for its fades, drag a box to select many clips, lines show when something snaps or sits in the middle
- Between two clips, a button for adding or changing the transition
- On the picture by hand: double-click a title to write in it, resize from any corner, turn with the round handle
- Smart tools: cut out silence, mark beats, remove noise, dip music under speech, blur or pixelate an area, follow a moving object, smooth slow motion, automatic colour, split screen
- Sound: volume, fades, bass, middle, treble, left-right, clear voice, mains hum removal, softer S sounds, ten voice effects
- Edit by text: write out the speech, select words, cut them, and the video follows
- Remove or blur the background behind people without a green screen; make a wide video vertical with the person kept in view; stabilise shaky video; speed ramps
- Adjustment layer that grades everything under it; picture in picture with border, corners and shadow; fisheye, water, kaleidoscope, cartoon, comic dots, light leak and tilt blur
- Split a finished video at its scene changes; line up recordings of the same moment by their sound
- Titles that move letter by letter, counters and countdowns; guides for thirds, and for the parts of a tall video that TikTok, Reels and Shorts cover
- Six templates that build a whole video from your files with your music under it, and twelve sound effects
- Colour tables (`.cube`), match the colours of the clip before, red-green-blue scopes; soft masks
- Put a title behind a person; cut clips to the beat; even out loudness (-16 LUFS); voice effects; record camera or screen
- Simple music maker: pick one of eighteen styles and a whole song plays; change it with squares for drums, notes for instruments, a volume slider for each and a few sound settings; then put it in the video. New melody keeps the sounds and changes the tune
- Advanced music maker, laid out like FL Studio: browser, channel rack, playlist, piano roll and mixer (F5, F6, F7, F9, Alt+F8), each in its own window that you can move, resize, fill the screen with or close. The layout is remembered; Ctrl+Shift+H puts the windows back. Scales and chords, 27 drums and 43 instruments (one drum and three synths you shape yourself) and your own sounds, recording from the computer or a MIDI keyboard, eighteen styles that write a whole song as long as your video, WAV and MIDI files. A song in the video can be opened and changed again
- VST3 instruments such as Serum or Vital, and one VST3 effect for each instrument, in the Windows and Linux app, with their own window. Effects are heard when the song plays, not on single keys. Any knob of a plug-in can follow an automation line: find it by name, or move it in the window and press "Automate the last knob I moved". Not possible: plug-ins that come inside FL Studio (Sytrus, Harmor), because only FL Studio can open them. Not there: VST2, the Mac
- Two big synths of its own instead: My harmonics (draw the level of 32 harmonics, or take them from a sound) and My FM synth (four operators that bend each other's pitch, with six ready sounds)
- Several notes at once: Ctrl+drag selects, then drag them to another pitch or time, Ctrl+Up and Down moves an octave, Alt+wheel changes the force. Keys light up while notes sound
- Music helpers: tap the tempo, one bar of counting before recording, faint notes of the other instruments in the piano roll, and Shift+click on the bar numbers to repeat a part of the song
- WAV (8 to 32 bit, up to 96 kHz), MP3 and MIDI files can be dropped into the music maker
- More music tools: automation lines, arpeggios, three-band EQ, compressor, chorus, flanger, phaser, bit crush, metal, side to side, time effects (half speed, repeat, tape stop, scratch, backwards), SoundFont (.sf2) instruments, voice tuning to the key, glide between notes, moving the whole song up or down, vocoder, a gate in step with the song, loudness for the whole song, sample slicing and reversing, chord and bass writer, 27 note tools (strum, chop, join, drum roll, echo, get louder, new tune in the same rhythm and more), MIDI import, each track as its own WAV, voice recording on top of the song
- Free routing in the mixer: every strip can go into any other strip, to the master or nowhere, and send a part of its sound to up to eight more
- Several playlists in one song that share its patterns and instruments. The open one is played and goes into the video
- Groups in the mixer that share volume and effects, slide notes, left-right and fine pitch for each note, triplets, 18 chord types, 19 scales, cut groups, one instrument that brings another along, pump that follows any instrument, stereo width, filter wobble, three kinds of drive, room size and echo time
- Playlist with up to 100 tracks that you can name and mute: drag clips to move them, drag their edges to trim, Ctrl+drag to copy or select, right-click to delete. Tools for the playlist and the piano roll (with Shift): draw P, paint B, select E, slice C, mute T, erase D
- Effects on the whole song, a seven-band equalizer you drag on a graph, an old-tape effect, and automation lines for how much of an effect is heard
- Channel rack: drag to reorder, double-click to rename, right-click for more, and a graph for the force, left and right, fine pitch or brightness of each step. F4 makes a new pattern, F2 renames it. "Write down what I just played" turns your last playing into a pattern, even without recording
- Loops: fit a loop to the tempo of the song at the same pitch, take the tempo from a loop, turn singing or humming into notes
- Playlist: names for the parts of a song, insert or remove a bar, mute or split a pattern, ready shapes for automation lines
- Eight time signatures from 3/4 to 12/8, and a tempo line that changes the speed inside a song
- Sound clips straight in the playlist: move, trim, cut, fade, set the volume, zoom in, make slower or faster at the same pitch (Ctrl+drag an end, or press Stretch); drop a file on the bar where it should start
- Live: start and stop patterns on the beat with the mouse or the keys 1 to 9, then keep what you played as the song
- Effect chain for every instrument and group: up to ten of 21 effects in any order, each with its own mix
- Split a finished song into voice, drums, bass and the rest, on your device. The model (79 MB, Deezer's Spleeter) downloads once from Hugging Face; songs up to 10 minutes
- Not there, compared with FL Studio: a time signature that changes inside a song, more than one VST3 effect for each instrument, and Image-Line's own plug-ins and sound library
- One colour at a time: change the hue, strength or brightness of only the reds, only the blues and so on
- Colour nodes: up to 20 sets of colour settings, one after another or side by side, each for the whole picture or one area
- Remove an object: fill it from the edges, or with the empty background found from many moments (still camera)
- Trails and stop motion
- Keyframes for colour, effects, crop and mask too
- Title styles: two colours, glow, letter and line gaps, outline colour and width
- Export that fits in 10, 25 or 50 MB, and sound as WAV
- HDR export (10-bit HLG, VP9) with brighter lights
- Edit together: two people in one project at the same time, connected directly by a code, no account. Both see the same open timeline
- Scopes with four views: colours, brightness, colour circle, histogram
- A blurred copy of the clip in the empty bars at the sides
- Colour wheels and curves, more blend modes, masks drawn by hand, show the original
- Speed curve and keyframe easing you set yourself; group clips, turn clips off; own fonts and saved style presets
- Gaming montage: finds your kills in CS2 and Valorant by the outline in the kill feed (other games: by loud moments), cuts to them, adds a kill effect or slow motion to all of them at once
- Timeline at 24, 25, 30, 50 or 60 frames a second; clips that turn in 3D
- Cut between two to four cameras while the video plays
- Compressor and sound level meter; earlier versions of the project to go back to
- Fast cutting: clips on the main lane stay together, Q and W trim at the playhead, Alt+drag slips the footage, right-click menu, Ctrl+K finds any tool
- Sound bars that move with the music; export settings for YouTube, TikTok, Instagram and WhatsApp
- Export: MP4 up to 4K 60 fps, several shapes in one go, GIF, M4A sound, SRT subtitles, PNG frame, whole timeline or a range; wide, vertical, square, portrait, 4:3 and 21:9

**AI helper (optional, off until you set it up):** finds the best moments, translates and corrects subtitles, writes a title and description. Use your own Claude API key (Anthropic charges your account) or [Ollama](https://ollama.com) on your own computer for free. Only the text of the speech and subtitles is sent, never video or sound. The key is stored unencrypted on your device and never goes into a project file.

**Limits:** on Windows the finished file is written to disk while it exports. Where the system cannot do that (Linux, older macOS) it is held in memory, so very long 4K exports can fail there. MP4 uses H.264 when the system can encode it, otherwise HEVC, AV1 or VP9.

`ui/pages.js` holds the pages, timelines, tracks and mixer, source viewer, trim modes, node graph and export queue. `ui/music.js` is the music maker. It builds every sound itself, so songs contain no samples from others. `src-tauri/src/plugins.rs` runs VST3 plug-ins in a second process, so a crash there cannot close Snip. `ui/ai.js` is the AI helper and `ui/gif.js` writes GIFs.

The interface font is [Geist](https://github.com/vercel/geist-font) (SIL Open Font License).

`ui/lib` holds [Mediabunny](https://mediabunny.dev) 1.66.8 and its AAC encoder, unmodified (MPL-2.0; the encoder contains FFmpeg code under LGPL 2.1).

## Release and updates

1. Once: add the update signing key as the Actions secret `TAURI_SIGNING_PRIVATE_KEY`. Without it, installers still build but contain no updates. Keep a backup: installed apps only accept updates signed with this key.
2. Set `version` in `src-tauri/tauri.conf.json`, then push the matching tag, such as `v0.2.0`. Publishing a release with that new tag on GitHub's Releases page does the same.

The app reads `latest.json` from this repository's latest release without signing in, so updates only work while the repository is public.

`installer/` is the Windows installer window. It carries the standard `-setup.exe` and runs it silently, so removing Snip and updates work the usual way. The release run installs, opens, exports and removes the app on Windows before it publishes.

## Develop

    npx @tauri-apps/cli@2 dev      # run the app (Linux needs libwebkit2gtk-4.1-dev and libasound2-dev)
    npx @tauri-apps/cli@2 build    # installers
    cd src-tauri && cargo test     # file writer
    node test.js                   # preview and export, needs playwright and ffmpeg
    node test-projects.js          # project manager, music projects, loop
    node test-look.js              # first start, help, trying things out, settings
    node test-tools.js             # editing tools, needs the same
    node test-studio.js            # the bigger tools; downloads two pictures once; add part names to run only those
    node test-speech.js            # automatic subtitles, downloads the speech model once
    node test-smart.js             # smart tools, needs the same
