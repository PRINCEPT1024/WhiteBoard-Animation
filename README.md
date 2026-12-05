# Whiteboard Studio

[![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/PRINCEPT1024/WhiteBoard-Animation?quickstart=1)

Make professional whiteboard explainer videos without writing code. A drawn
hand sketches symbols, writes your headlines, draws charts and arrows, and the
camera glides from board to board. Build the animation in a visual editor,
then export a **1080p or 4K MP4** with your voice-over.

Made for selling explainer videos to businesses: one project per client, a
watermarked preview for approval, then the clean final video.

![Whiteboard Studio editor](docs/studio-editor.jpg)

## Features

- **Visual editor**: click, drag and resize everything on the board; edit text,
  colours and timing in the side panel; undo/redo; autosave.
- **A folder per project**: `projects/<name>/` holds the animation
  (`project.json`), imported images and audio (`assets/`), and exported videos
  (`exports/`).
- **Image import**: logos, product shots and screenshots (PNG, JPG, WEBP, GIF,
  SVG). Use the Image button or drag a file onto the board.
- **45 business symbols with suggestions**: the symbol picker suggests symbols
  that match the words in your scene ("grow your sales" suggests charts and a
  shopping cart). Each selected symbol also shows related ones you can add with
  one click.
  ![Symbol picker with suggestions](docs/studio-symbols.jpg)
- **Word marks**: underline, circle or highlight any word after it's written.
- **Charts, arrows, boxes, lines**, captions, brand colours, hand or marker style.
- **Audio import (voice-over or music)**: click **♪ Audio** and import an MP3,
  WAV, M4A, AAC or OGG file. The audio plays from 0:00 across your scenes, so
  with two 10-second scenes and a 30-second recording, scene 1 hears 0:00–0:10,
  scene 2 hears 0:10–0:20, and a blank scene is added for 0:20–0:30. You can
  instead keep the last scene on screen, or cut the audio when the scenes end.
  Set a scene's **Fixed length** (Scene tab) to line it up with a sentence.
- **Preview and export** from inside the app, with sound, and an optional watermark.

## Start the Studio

### On GitHub (nothing to install)

1. Click the **Open in GitHub Codespaces** button at the top of this page (or on the repo page click the green **<> Code** button → **Codespaces** tab → **Create codespace on main**).
2. Wait a few minutes the first time while it installs everything. The Studio
   opens in a new browser tab. If it doesn't, open the **Ports** tab and click
   the globe next to port 8080.
3. Projects you create are saved in the Codespace's `projects/` folder. To keep
   them in GitHub, commit them from the **Source Control** panel (left sidebar),
   or run `git add projects && git commit -m "My projects" && git push` in the
   terminal.
4. Stop the Codespace when you're done (**Code → Codespaces → … → Stop**) to save
   your free monthly hours.

### On your own computer

Requirements: [Node.js 18+](https://nodejs.org), and [ffmpeg](https://ffmpeg.org)
for video export (`winget install ffmpeg` on Windows, `brew install ffmpeg` on Mac).

```bash
git clone https://github.com/PRINCEPT1024/WhiteBoard-Animation.git
cd WhiteBoard-Animation
npm install
npx playwright install chromium
npm start
```

Then open **http://localhost:8080**.

## Using the editor

| Area | What it does |
| --- | --- |
| **Toolbar** | Add text, a symbol, an image, arrows, boxes, underline/circle/highlight marks, bar charts and lines |
| **Board** | Click to select, drag to move, drag the corner to resize. Centred items snap to the middle. |
| **Draw new items** | When ticked (toolbar), the hand draws each item as you add it. Click the board to skip. |
| **Scenes** (left) | Each scene is one board. Add, reorder, duplicate or delete them. |
| **Drawing order** (left) | Items are drawn top to bottom; use ↑ ↓ to change the order. |
| **Element tab** | Text, size, colours, word marks, draw time, pause before, "draw with previous" |
| **Scene tab** | Caption, how the camera arrives, scene length (to match a voice-over), suggested symbols |
| **Project tab** | Brand colours, font, hand or marker, captions, watermark, voice-over/music |
| **Preview** | Plays the whole video from the current scene |
| **Export video** | Renders an MP4 into `projects/<name>/exports/` with a download link |

Shortcuts: <kbd>Del</kbd> remove · <kbd>Ctrl</kbd>+<kbd>D</kbd> duplicate ·
<kbd>Ctrl</kbd>+<kbd>Z</kbd> undo · <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> redo ·
arrow keys nudge (<kbd>Shift</kbd> for bigger steps).

## Make videos with GitHub Actions

Open the **Actions** tab → **Render videos** → **Run workflow**. Pick a project
(or leave it empty for all), a watermark and 1080p/4K. When it finishes, download
**videos** under *Artifacts*. It also runs by itself whenever a project changes
on `main`.

## Command line

```bash
node tools/render.mjs projects/my-video
node tools/render.mjs projects/my-video --watermark "PREVIEW"
node tools/render.mjs projects/my-video --audio voiceover.mp3 --scale 2
node tools/render.mjs projects/my-video --stills 5,30,58
```

| Option | Meaning |
| --- | --- |
| `-o, --out <file>` | Output file (default `projects/<name>/exports/<name>.mp4`) |
| `--audio <file>` | Voice-over or music (or set it in the Project tab) |
| `--scale 2` | 3840x2160 (4K) instead of 1920x1080 |
| `--fps <n>` | Frames per second (default 30) |
| `--watermark <text>` | Watermark on every frame |
| `--stills <t1,t2>` | PNG stills at these times instead of a video |
| `--workers <n>` | Parallel browser pages (default: CPU count, max 6) |

## Share a web link (optional)

The **Publish player** workflow puts a read-only player for all projects on
GitHub Pages: turn on **Settings → Pages → Source: GitHub Actions**, then re-run
the workflow. Free accounts can only use Pages on public repositories.

## What's inside

```
index.html, app/          Whiteboard Studio (editor UI + server with the project API)
player.html               stand-alone player (used by the exporter and GitHub Pages)
src/engine.js             animation engine (timeline, camera, pen, elements)
src/icons.js              45 symbols, keywords and suggestions
src/hand.js               the drawing hand / marker artwork
tools/render.mjs          MP4 / PNG exporter (Playwright + ffmpeg)
projects/<name>/          one folder per animation
docs/SCRIPT_REFERENCE.md  every setting in project.json
```

## Licences

The handwriting fonts are under the SIL Open Font License (see
`assets/fonts/OFL-*.txt`), which allows commercial use in videos. All symbols
and the hand artwork are original to this project.
