# Driving shotforge from an agent

The MCP server exposes the same core the editor uses. Anything it renders is byte-identical to what the editor would export for the same project.

## Start it

```bash
npm install
npm run build:core
npx tsx packages/agent/src/mcp.ts      # dev
# or, after a build
npx shotforge-mcp                      # stdio
```

Register it with any MCP client (Claude Desktop, Cursor, Codex, your own loop):

```json
{
  "mcpServers": {
    "shotforge": {
      "command": "npx",
      "args": ["-y", "tsx", "/absolute/path/to/shotforge/packages/agent/src/mcp.ts"]
    }
  }
}
```

## Tools

| Tool | Arguments | Returns |
| --- | --- | --- |
| `list_themes` | - | theme ids, layouts, moods, tags |
| `list_store_targets` | - | exact pixel sizes, store, required flag, source URL |
| `create_project` | `path`, `name?`, `app_name?`, `theme?`, `screens?` | project file + screen list |
| `demo_project` | `path` | a filled four-screen demo with generated mock app art |
| `get_project` | `path` | settings, screens, copy, image status |
| `add_screen` | `path`, `headline`, `subhead?`, `badge?`, `image_path?`, `locale?` | the new screen |
| `set_screen_copy` | `path`, `screen`, `locale?`, `headline?`, `subhead?`, `badge?`, `stat?`, `stat_label?`, `stops?` | resolved copy |
| `list_styles` | - | six writing styles, their Latin and Arabic families, every bundled font |
| `set_style` | `path`, `style`, `screen?` | style applied to the project or one screen |
| `set_scene_layers` | `path`, `screen`, `layers[]` | composed scene, or back to the layout with `[]` |
| `set_background` | `path`, `screen?`, `kind?`, `colors?`, `angle?`, `intensity?`, `pitch?`, `image?`, `fit?` | background applied |
| `set_device` | `path`, `screen?`, `key?`, `scale?`, `tilt?`, `x?`, `y?`, `crop?`, `frame?`, `show_frame?` | device overrides applied |
| `render_scene` | `out_path`, `target`, `layers[]`, `background?`, `theme?`, `app_name?` | PNG path and exact size |
| `set_theme` | `path`, `theme`, `screen?` | theme + layout |
| `import_screenshot` | `path`, `screen`, `image_path`, `fit?`, `zoom?` | bytes embedded |
| `render_screen` | `path`, `screen`, `target`, `locale?`, `out_path?` | PNG path and exact dimensions |
| `export_set` | `path`, `out_dir`, `targets?`, `locales?`, `format?` | file count, folder tree, ZIP |
| `validate_project` | `path`, `targets?`, `locales?` | issues + how many images would be produced |

`stat`, `stat_label` and `stops` feed the layouts that feature a number
(`big-number`) or a route line (`timeline`). They are per-screen and
per-language, and nothing is drawn when you leave them out: a layout never
invents a figure for your app.

## Composed scenes

The preset layouts cover the common cases. When they do not, compose the screen
from layers instead. A layer is one element: `text`, `rect`, `ellipse`, `line`,
`image`, `device` or `chip`. Every layer takes `x`, `y`, `w`, `h` as fractions
of the canvas (0..1), plus `rotation` in degrees, `opacity` 0..1, `z` for paint
order, and `anchor` (`top-left` or `center`). Text layers take `font`
(`family`, `weight`, `size` in px at the 1320px reference width, `tracking`,
`lineHeight`, `uppercase`, `italic`). Device layers take `device`, `tilt`,
`src` for the screenshot and a `frame` override.

Geometry in fractions is what makes a spec portable: the same scene is correct
at 1320x2868 for the App Store and 1080x1920 for Play.

A worked bento card, rendered in one call with no project file:

```json
> render_scene {
    "out_path": "./shots/bento.png",
    "target": "play-phone",
    "background": { "kind": "gradient", "colors": ["#0b0f1a", "#111a2e", "#05070d"], "angle": 160 },
    "layers": [
      { "kind": "text", "x": 0.08, "y": 0.06, "w": 0.84, "text": "Everything in one place",
        "fill": "#f4f6ff", "font": { "family": "Inter", "weight": 800, "size": 104, "tracking": -0.03 } },
      { "kind": "rect", "x": 0.08, "y": 0.2, "w": 0.4, "h": 0.24, "fill": "#151d33", "radius": 0.12 },
      { "kind": "image", "x": 0.1, "y": 0.215, "w": 0.16, "h": 0.21, "src": "<data-url>", "radius": 0.1 },
      { "kind": "rect", "x": 0.52, "y": 0.2, "w": 0.4, "h": 0.24, "fill": "#ffb020", "radius": 0.12 },
      { "kind": "text", "x": 0.56, "y": 0.235, "w": 0.32, "text": "24,860",
        "fill": "#1a1206", "font": { "family": "Archivo Black", "size": 92, "tracking": -0.04 } },
      { "kind": "device", "x": 0.12, "y": 0.5, "w": 0.36, "h": 0.4, "src": "<data-url>", "tilt": -6 },
      { "kind": "chip", "x": 0.52, "y": 0.71, "text": "NEW", "fill": "#3ddc84" }
    ]
  }
{"path":"shots/bento.png","width":1080,"height":1920,"layers":7}
```

The same layers can live in a project, where the editor shows them and they
export with the set:

```json
> set_scene_layers {"path":"./shots/ledger.json","screen":1,"layers":[ ... ]}
{"screen":1,"layers":7,"mode":"composed"}

> set_scene_layers {"path":"./shots/ledger.json","screen":1,"layers":[]}
{"screen":1,"layers":0,"mode":"layout"}
```

Background and device, per screen or for the whole set:

```json
> set_background {"path":"./shots/ledger.json","kind":"grid","colors":["#0a0d14","#1c2536"],"pitch":72,"intensity":0.5}
> set_device {"path":"./shots/ledger.json","screen":2,"tilt":-6,"scale":0.92}
```

## Writing styles and languages

`list_styles` returns the six styles and the family each one uses for Latin and
for Arabic, so a project does not lose its voice when it switches language:

| style | Latin | Arabic |
| --- | --- | --- |
| grotesque | Inter | Cairo |
| display | Archivo Black | Cairo |
| serif | Instrument Serif | Noto Naskh Arabic |
| condensed | Archivo Narrow | Noto Kufi Arabic |
| mono | JetBrains Mono | Noto Kufi Arabic |
| script | Caveat | Noto Naskh Arabic |

```json
> set_style {"path":"./shots/ledger.json","style":"serif"}
{"style":"serif","scope":"project"}

> set_style {"path":"./shots/ledger.json","screen":2,"style":"mono"}
{"style":"mono","scope":"screen 2"}
```

Arabic renders as shaped runs: letters join and read right to left in the
exported PNG, a right-to-left locale hangs its copy on the right edge and
mirrors side-anchored compositions. Letter spacing is dropped for Arabic runs,
because drawing character by character would break every join.

## The shelf test

A store page shows a screenshot a few hundred pixels wide and people decide
from that. `shelf_preview`, `analyze_screens`, `score_set` and `improve_set`
render at that width, measure the result, and re-compose until it passes.

Display widths used (CSS px, measured on the live Apple product page):

| surface | width |
| --- | --- |
| Apple product page, window 1000-1319 px | 157 |
| Apple product page, window 1320 px and up | 230 |
| Apple product page, narrow viewport | 300 |

TO VERIFY, not yet measured, and therefore not used as a default anywhere:
Google Play's screenshot width on a desktop listing, and the width of a
screenshot in the App Store app's search results. Treat both as open questions
until someone measures them on the live surface.

Five measurements per screen, all read from the rendered pixels:

- **headline size**, in arcminutes, from the tallest run of ink in the copy
  area (96 dpi reference, 400 mm viewing distance, both stated so it can be
  re-derived)
- **contrast**, WCAG ratio between the strongest ink and the modal ground of
  the copy area
- **subject detail**, edge energy inside the device shell, 0..1
- **copy load**, words across headline and support line
- **rhythm**, the spread of headline sizes across the deck

The set scores at its weakest screen, minus a rhythm penalty. Not an average: an
average hides the one screen nobody can read. Every score is returned next to
the raw number behind it, so a disagreement can be argued with numbers.

```json
> analyze_screens {"path":"./shots/ledger.json","width":157}
{"screens":[{"index":1,"metrics":{"headlineArcmin":77.3,"contrast":11.8,"subjectDetail":0.36,"words":12},"score":73}],
 "set":{"score":41,"weakest":53,"notes":["screen 3: 14 words of copy"]}}

> score_set {"path":"./shots/ledger.json"}
{"score":41,"weakest":53,"notes":[...]}

> shelf_preview {"path":"./shots/ledger.json","out_dir":"./shots/shelf"}
{"width":157,"files":[{"screen":1,"path":"shots/shelf/screen-1-157px.png","width":157,"height":341}]}

> improve_set {"path":"./shots/ledger.json","out_path":"./shots/ledger-tuned.json","budget":240}
{"before":41,"after":64,"steps":[{"screen":3,"score":67,"now":73,"theme":"aurora","layout":"hero-top","tried":240}]}
```

`improve_set` searches themes and layouts per screen, but it judges every
candidate by what it does to the whole set with the other screens held still.
Optimising each screen on its own makes the deck incoherent: two screens jump
to 100, the rest stay put, and the rhythm penalty eats the gain. It never
rewrites the author's copy: a headline that is too long for a layout shows up
as a copy-load note, so shortening it stays the author's decision.

Two rules keep the search honest. A screen whose headline was cut with an
ellipsis scores zero, and because a set scores at its weakest screen, one cut
headline sinks the whole set: good contrast and a tidy word count cannot
rescue words that are gone. And a candidate has to gain at least
`MIN_SET_GAIN` (3 points) before the search will switch a screen, so nobody
comes back to a reshuffled composition for a point they cannot see at 157px.

## Starting from screenshots you already have

`import_screenshots` reads real screenshots instead of inventing a project:

```
> import_screenshots {"files":["./raw/home.png","./raw/history.png"],"out_path":"./shots/imported.json","app":"Ledger"}
{"wrote":"./shots/imported.json","ocr":true,"theme":"nightbus",
 "screens":[{"screen":1,"crop":{"top":60,"bottom":98,"left":0,"right":0},
             "palette":{"background":"#080808","ink":"#f8f8f0","accent":"#d8b880"},
             "headline":"Oujda Sale","phrases":["Oujda Sale","Recent trips","Where to?"],"wordsRead":23}]}
```

What it reads is measured, not guessed: the palette comes from the pixels, the
status bar and the system nav bar are cropped when there is a clear gap that
proves they are chrome, and the theme is whichever one is closest to the colours
actually on the screen. Copy is only ever a phrase quoted from that screen, and
the phrases it offers are the lines whose type is biggest. Clock times, train
numbers and other values are filtered out of the candidates, because the biggest
word on plenty of screens is a number that would make a nonsense headline.

The words come from a local Tesseract binary. When there is none, the tool says
so in `notes`, writes no copy, and the screen starts blank: it does not
paraphrase the app, because it cannot know what the app does.

## A real session

```
> list_themes
39 themes. Aurora (hero-top), Paperlight (magazine), Neon Grid (poster-type), ...

> create_project {"path":"./shots/ledger.json","app_name":"Ledger","theme":"aurora","screens":4}
{"path":"./shots/ledger.json","screens":[{"index":1,"headline":"Say it in one line",...}]}

> set_screen_copy {"path":"./shots/ledger.json","screen":1,"headline":"Every account, one quiet view","subhead":"Balances, bills and spending without the spreadsheet.","badge":"Money, clear"}
{"screen":1,"locale":"en","copy":{"headline":"Every account, one quiet view",...}}

> set_screen_copy {"path":"./shots/ledger.json","screen":1,"locale":"es","headline":"Todas tus cuentas, en una vista"}
{"screen":1,"locale":"es","copy":{"headline":"Todas tus cuentas, en una vista",...}}

> import_screenshot {"path":"./shots/ledger.json","screen":1,"image_path":"./captures/home.png"}
{"screen":1,"bytes":482119,"fit":"cover","zoom":1}

> set_theme {"path":"./shots/ledger.json","theme":"midnightstage","screen":1}
{"theme":"midnightstage","screen":1,"layout":"spotlight"}

> render_screen {"path":"./shots/ledger.json","screen":1,"target":"appstore-iphone-6.9"}
{"path":"shots/screen-1-1320x2868.png","width":1320,"height":2868,"bytes":2718281}

> export_set {"path":"./shots/ledger.json","out_dir":"./shots/out","targets":["appstore-iphone-6.9","play-phone","play-feature-graphic"],"locales":["en","es"]}
{"images":27,"zip":"shots/out/shotforge-set.zip","byTarget":{"appstore-iphone-6.9":8,"play-phone":8,"play-feature-graphic":8}}
```

## The bundle layout

```
out/
  app-store/appstore-iphone-6.9/en/01-every-account-one-quiet-view-en-1320x2868.jpg
  app-store/appstore-iphone-6.9/es/01-todas-tus-cuentas-en-una-vista-es-1320x2868.jpg
  google-play/play-phone/en/...
  google-play/play-feature-graphic/en/01-...-1024x500.jpg
  shotforge-manifest.json
```

The manifest records the project name, theme, timestamp and every file with its pixel size, so an upload script can check what it is about to send.
