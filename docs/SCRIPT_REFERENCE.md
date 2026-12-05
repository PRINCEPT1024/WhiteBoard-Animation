# Project file reference

Everything you do in the Studio editor is saved to `projects/<name>/project.json`.
You never have to touch this file, but it's plain JSON, so you can also edit it
by hand (or on GitHub). This page lists every setting.

A project has global settings and a list of scenes. Each scene is one "board"
(1920 x 1080 units); the camera travels from board to board.

```json
{
  "title": "My video",
  "fps": 30,
  "captions": true,
  "watermark": "Preview",
  "audio": "assets/voiceover.mp3",
  "theme": { "ink": "#1d2433", "accent": "#2563eb", "accent2": "#f59e0b", "font": "Kalam", "hand": "hand" },
  "scenes": [ { "caption": "...", "elements": [ ... ] } ]
}
```

## Global settings

| Key | Default | Meaning |
| --- | --- | --- |
| `fps` | 30 | Export frame rate |
| `captions` | true | Show each scene's `caption` as a subtitle (`false` hides them) |
| `watermark` | none | Text in the top-right corner of every frame |
| `audio` | none | Audio file in the project's `assets/` folder; it plays from 0:00 across the scenes |
| `audioFit` | `"blank"` | When the audio is longer than the scenes: `"blank"` adds an empty scene for the rest, `"hold"` keeps the last scene on screen, `"cut"` stops the audio when the scenes end |
| `audioDuration` | measured | Length of the audio in seconds. The Studio and exporter measure it; you only need it if ffprobe isn't installed |
| `outro` | 0.5 | Seconds of stillness at the very end |

### `theme`

| Key | Default | Meaning |
| --- | --- | --- |
| `ink` | `#1d2433` | Line and text colour |
| `accent` | `#2563eb` | Main brand colour (fills, underlines, highlights) |
| `accent2` | `#f59e0b` | Second brand colour |
| `paper` | `#fdfdfb` | Board colour |
| `good` / `bad` | green / red | Used by `check`, `cross`, `target`, circles |
| `font` | `Kalam` | `Kalam`, `Caveat`, or any font you load in `src/styles.css` |
| `hand` | `hand` | `hand`, `marker` (pen only) or `none` |
| `strokeWidth` | 5 | Default line weight |

Wherever a colour is accepted you can use a theme key (`"accent"`, `"bad"`) or any CSS colour.

## Scenes

| Key | Default | Meaning |
| --- | --- | --- |
| `elements` | | What gets drawn, in order |
| `transition` | `pan-right` | How the camera arrives: `pan-right`, `pan-left`, `pan-down`, `pan-up`, `zoom`, `cut` |
| `caption` | | Subtitle shown during the scene |
| `duration` | auto | Fixed scene length in seconds, including the camera move into the scene (two 10 s scenes play 0:00–0:10 and 0:10–0:20); use it to match a voice-over. Elements that take longer still finish. |
| `hold` | 2 | Pause after the last element when `duration` isn't set |
| `zoom` | 1 | Camera zoom for this scene (e.g. 1.2 to push in) |
| `background` | | Colour fill for this board only |

## Element timing (all elements)

Elements are drawn one after another with a short pause. You rarely need to
time them, but you can:

| Key | Meaning |
| --- | --- |
| `dur` | Seconds to draw this element (each type has a sensible default) |
| `after` | Extra pause before this element |
| `at` | Start at exactly this many seconds into the scene |
| `with: "prev"` | Start together with the previous element |
| `hand: false` | Draw without the hand (e.g. a background element) |

Coordinates are in board units: x from 0 (left) to 1920, y from 0 (top) to 1080.

## Element types

### `text`
```json
{ "type": "text", "text": "Your customers are busy.", "x": 960, "y": 120, "size": 110, "bold": true, "underline": "busy." }
```
`x`, `y`: anchor (y is the top of the text). `align`: `center` (default), `left`, `right`.
`size` (72), `color`, `bold`, `font`, `lineHeight` (1.25). Use `\n` for line breaks.

Mark a word automatically after it is written (the value is a word from the
text, or `true` for the whole first line, or an object with `word`, `color`, `double`):

- `"underline": "busy."`
- `"circle": "customers."`
- `"highlight": "watched."` (highlighter-pen stroke behind the word)

### `icon`
```json
{ "type": "icon", "icon": "lightbulb", "x": 470, "y": 560, "size": 300 }
```
`x`, `y` is the centre. Options: `size` (220), `color` (line colour), `fill`
(replace all fill colours), `colors` (map, e.g. `{"accent": "#e11d48"}`), `noFill`, `strokeWidth`.

Available symbols (45): `person`, `team`, `chat`, `heart`, `thumbs-up`,
`graduation`, `chart-up`, `pie-chart`, `building`, `briefcase`, `trophy`,
`target`, `rocket`, `flag`, `lightbulb`, `puzzle`, `magnifier`, `question`,
`gear`, `key`, `money`, `cart`, `percent`, `truck`, `house`, `laptop`, `phone`,
`cloud`, `globe`, `robot`, `lock`, `shield`, `clock`, `hourglass`, `calendar`,
`document`, `bell`, `envelope`, `pin`, `check`, `cross`, `warning`, `star`,
`megaphone`, `arrow-right`.

To add your own symbol, add an entry to `ICONS` in `src/icons.js` (paths in a
100 x 100 box) and a line of matching words to `KEYWORDS` so the editor can
suggest it.

You can also pass a custom icon inline: `"icon": { "strokes": ["M10,10 L90,90"], "fills": [] }` (paths in a 100 x 100 box).

### `arrow`
```json
{ "type": "arrow", "from": [740, 560], "to": [1180, 560], "bend": -0.25 }
```
`bend` curves the arrow (0 = straight, negative bends the other way). `head` (26), `color`, `strokeWidth`.

### `underline`, `circle`, `highlight`
Freehand marks at explicit positions (usually you'll use the text shortcuts instead).
- `underline`: `x`, `y`, `w`, `double`
- `circle`: centre `x`, `y`, size `w`, `h`
- `highlight`: `x`, `y` (centre line), `w`, `h`

### `box`
```json
{ "type": "box", "x": 560, "y": 700, "w": 800, "h": 140, "fill": "accent", "fillOpacity": 0.12 }
```
Rounded rectangle; `radius` (24), `color`, `fill`, `fillOpacity`.

### `barchart`
```json
{ "type": "barchart", "x": 200, "y": 260, "w": 760, "h": 540, "values": [2, 3, 5, 8],
  "labels": ["Q1", "Q2", "Q3", "Q4"], "trend": true, "trendColor": "accent2" }
```
`x`, `y` is the top-left of the plot. `colors` cycles per bar; `max` fixes the scale.

### `line`
```json
{ "type": "line", "points": [[200, 800], [500, 600], [800, 650], [1100, 300]], "smooth": true }
```

### `path`
Any SVG path drawn by the pen: `d` (string or list), `x`, `y`, `scale`, `fill`.

### `image`
```json
{ "type": "image", "src": "assets/client-logo.png", "x": 760, "y": 300, "w": 400, "h": 200 }
```
Revealed with a sweeping pen; ideal for client logos and screenshots. `src` is
relative to the project folder; the editor's Image button copies files into
`projects/<name>/assets/` for you. `x`, `y` is the top-left corner.
