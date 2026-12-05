# Whiteboard Animator

Professional whiteboard explainer videos from a simple JSON script. A hand
draws icons, writes headlines, sketches charts and arrows, and the camera pans
across the board between scenes. Preview in the browser, then export a
broadcast-ready **1080p or 4K MP4**, optionally with your voice-over.

Made for selling explainer videos to businesses: write a script per client,
send a watermarked preview, then deliver the clean MP4.

## Quick start

Requirements: Node 18+, ffmpeg.

```bash
npm install
npx playwright install chromium
```

Preview in the browser (space = play/pause, arrows = skip):

```bash
npm start
```

Then open http://localhost:8080/ and pick a script from the dropdown.

Export the demo to `out/demo-sales-pitch.mp4`:

```bash
npm run render:demo
```

## Making a video for a client

1. Copy `scripts/template-product-explainer.json` to `scripts/<client>.json`.
2. Set the client's brand colours in `theme`, edit the scenes, and add the file
   to `scripts/index.json` so it shows up in the player.
3. Send a watermarked preview:
   ```bash
   node tools/render.mjs scripts/acme.json --watermark "PREVIEW" -o out/acme-preview.mp4
   ```
4. Record the voice-over, then deliver the final video (4K, with audio):
   ```bash
   node tools/render.mjs scripts/acme.json --audio voiceover.mp3 --scale 2 -o out/acme-final.mp4
   ```
5. Thumbnails for the client's YouTube or landing page:
   ```bash
   node tools/render.mjs scripts/acme.json --stills 5,30,58
   ```

Tip: time each scene to the voice-over with a scene's `"duration"` (seconds),
or stretch individual elements with `"dur"` and `"after"`.

## Exporter options

| Option | Meaning |
| --- | --- |
| `-o, --out <file>` | Output file (default `out/<script>.mp4`) |
| `--audio <file>` | Voice-over or music to mix in (or set `"audio"` in the script) |
| `--scale 2` | Render 3840x2160 (4K) instead of 1920x1080 |
| `--fps <n>` | Frames per second (default 30) |
| `--watermark <text>` | Stamp a watermark on every frame |
| `--stills <t1,t2>` | Export PNG stills at these times instead of a video |
| `--workers <n>` | Parallel browser pages (default: CPU count, max 6) |
| `--crf <n>` | x264 quality, lower is better (default 18) |

## What's inside

```
index.html               browser player
src/engine.js            animation engine (timeline, camera, pen, elements)
src/icons.js             30 business icons (lightbulb, chart, team, rocket...)
src/hand.js              the drawing hand / marker artwork
src/player.js            player controls; exposes window.WB for the exporter
tools/render.mjs         MP4 / PNG exporter (Playwright + ffmpeg)
tools/serve.mjs          local static server
scripts/*.json           video scripts (demo + template)
assets/fonts/            handwriting fonts (Kalam, Caveat, SIL OFL licence)
docs/SCRIPT_REFERENCE.md every element and option
.github/workflows/       renders all scripts to MP4 on every push
```

The full script format is in [docs/SCRIPT_REFERENCE.md](docs/SCRIPT_REFERENCE.md).

## Licences

The handwriting fonts are under the SIL Open Font License (see
`assets/fonts/OFL-*.txt`), which allows commercial use in videos. All icons and
the hand artwork are original to this project.
