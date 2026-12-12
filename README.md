# shotforge

**App Store and Google Play screenshots, painted at the exact store pixel size.**

Thirty-nine designed themes. Twenty layouts. Real per-language copy, Arabic included, shaped properly. A local-first editor that runs entirely in the browser, a CLI, and an MCP server so an agent can build the same set without touching the UI, or compose its own scene layer by layer when the presets are not enough.

```
App Store  1320x2868  ·  1284x2778  ·  1242x2208  ·  2064x2752
Play       1080x1920  ·  1920x1200  ·  feature graphic 1024x500
```

---

## What it looks like

Rendered by shotforge, at store size. Every image below is in `packages/web/public/gallery/` and is shown on the site's theme page.

| | |
| --- | --- |
| ![Aurora](packages/web/public/gallery/theme-aurora.jpg) | ![Paperlight](packages/web/public/gallery/theme-paperlight.jpg) |
| **Aurora** - hero copy above a device rising out of the frame | **Paperlight** - editorial page, serif headline, device running off the foot |
| ![Neon Grid](packages/web/public/gallery/theme-neongrid.jpg) | ![Midnight Stage](packages/web/public/gallery/theme-midnightstage.jpg) |
| **Neon Grid** - poster type over a hard grid | **Midnight Stage** - one device under a single beam |

The screenshots inside the phones are mock apps drawn in code (`packages/core/src/mockapp.ts`), so this repository ships no third-party screenshots or device artwork.

## Run the editor

```bash
git clone https://github.com/Bilalmesk/shotforge
cd shotforge
npm install
npm run dev          # http://localhost:5173
```

The editor is local-first: nothing is uploaded, and projects autosave to the browser. What the stage shows is the export - the canvas is created at the target's pixel size and only displayed smaller.

- Multiple screens, drag to reorder, duplicate, delete
- Per-screen copy in any number of languages, with fallback to the project default
- Drop a screenshot onto the stage to use it, with fit, zoom and vertical offset
- Per-screen theme and layout overrides
- Export one screen, or the whole set as a ZIP organised by store / device / language

Build the static site and regenerate the example gallery:

```bash
npm run examples
npm run build        # packages/web/dist
```

## CLI

```bash
npx shotforge new --app "Ledger" --theme aurora --out ledger.json
npx shotforge validate --project ledger.json
npx shotforge render --project ledger.json --out out \
  --targets appstore-iphone-6.9,play-phone --locales en,es
npx shotforge themes
npx shotforge targets
```

`render` writes a folder tree and a ZIP:

```
out/
  app-store/appstore-iphone-6.9/en/01-every-account-one-quiet-view-en-1320x2868.jpg
  google-play/play-phone/es/...
  shotforge-set.zip
```

## Upload screenshots you already have

The editor has an **Upload** view: drop screenshots straight off a phone and it
reads each one. It crops the status bar and the system nav bar, takes the palette
from the pixels, picks the closest theme, and starts a set from the screens you
dropped. The words on the screen are read by OCR, loaded on demand; when it
cannot load, the card says the words were not read rather than inventing copy.
Click a phrase the OCR found to use it as that screen's headline.

From a terminal, with a local Tesseract, the same read also measures the type
size of each line, so it can offer the biggest phrases first:

```
npx tsx packages/agent/src/cli.ts import --out shots/imported.json --app "Ledger" raw/home.png raw/history.png
```

## MCP server

```bash
npx shotforge-mcp        # stdio
```

Twelve tools over the same core the editor uses: `list_themes`, `list_store_targets`, `create_project`, `demo_project`, `get_project`, `add_screen`, `set_screen_copy`, `set_theme`, `import_screenshot`, `render_screen`, `export_set`, `validate_project`.

```
> create_project {"path":"./shots/ledger.json","app_name":"Ledger","theme":"aurora","screens":4}
> set_screen_copy {"path":"./shots/ledger.json","screen":1,"headline":"Every account, one quiet view","badge":"Money, clear"}
> set_screen_copy {"path":"./shots/ledger.json","screen":1,"locale":"es","headline":"Todas tus cuentas, en una vista"}
> import_screenshot {"path":"./shots/ledger.json","screen":1,"image_path":"./captures/home.png"}
> export_set {"path":"./shots/ledger.json","out_dir":"./shots/out","targets":["appstore-iphone-6.9","play-phone","play-feature-graphic"],"locales":["en","es"]}
{"images":27,"zip":"shots/out/shotforge-set.zip"}
```

Full tool reference and a longer session: [docs/MCP.md](docs/MCP.md).

## Composed scenes

The twenty layouts cover the common cases. When they do not, a screen can be
built from layers instead: `text`, `rect`, `ellipse`, `line`, `image`, `device`
and `chip`, each with its own position, size, rotation, opacity and z-order,
per-layer type, stroke, radius and shadow. Geometry is fractions of the canvas,
so one spec renders correctly at every store size.

`render_scene` in the MCP server draws a one-off scene with no project file;
`set_scene_layers` stores the layers on a screen so the editor shows them and
they export with the set. Screens with layers skip the preset layout, and the
editor and the MCP server paint from the same core renderer, so nothing an
agent can build is invisible in the UI. Worked examples are in
[docs/MCP.md](docs/MCP.md).

## Writing styles and languages

Six writing styles (grotesque, display, serif, condensed, mono, script), each
pairing a Latin family with an Arabic one, settable per project or per screen in
the editor and through `set_style`. Adding a language is a code and a label; the
editor's Copy tab already carries the locale switcher.

Arabic is a first-class case, not a locale flag. Noto Naskh Arabic, Noto Kufi
Arabic, Cairo and Tajawal are bundled under the OFL, copy renders as shaped runs
(headlines, subheads, kickers, captions and badges alike) so letters join and
read right to left, right-to-left locales hang their copy on
the right edge and mirror side-anchored compositions, and letter spacing is
dropped for Arabic runs because drawing character by character would break
every join. The tool supports Arabic; the words are yours to write or to have
checked.

## Store sizes, and where they come from

Every target in `packages/core/src/specs.ts` carries the documentation URL it was verified against on **12 December 2026**, and a test re-checks the rules.

| Target | Pixels | Store |
| --- | --- | --- |
| iPhone 6.9" | 1320x2868 | App Store, required |
| iPhone 6.5" | 1284x2778 | App Store |
| iPhone 5.5" | 1242x2208 | App Store |
| iPad 13" | 2064x2752 | App Store, required if the app runs on iPad |
| Phone | 1080x1920 | Google Play, required |
| 10" tablet | 1920x1200 | Google Play |
| Feature graphic | 1024x500 | Google Play, required to publish |

- Apple: [screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/) - up to 10 per device size, JPEG or PNG, no alpha. The iPhone Duo sizes (1398x2034 outer, 2007x2853 inner) become required in April 2027 for iOS 27.1 SDK builds and are not in the default set yet.
- Google Play: [preview assets](https://support.google.com/googleplay/android-developer/answer/9866151) - 2 to 8 phone screenshots, each side 320-3840 px, long side at most 2.3x the short side, 8 MB each.

Both stores reject alpha channels, so JPEG is the default export format.

Details: [docs/STORE-SPECS.md](docs/STORE-SPECS.md).

## How it is built

```
packages/core     project model, 18 themes, 12 layouts, renderer, export planner  (no DOM, no Node)
packages/web      the editor and the showcase site (Vite + React)
packages/agent    CLI and MCP server (Node, @napi-rs/canvas)
assets/fonts      six open-source families, bundled so a render is reproducible
```

The renderer takes a canvas-2D-shaped `Ctx`, which both the browser and Node satisfy, so the editor, the CLI and the MCP server paint with identical code. A theme is data - palette, type, background recipe, frame finish, decoration list, layout id - so adding one is adding an object, not a component.

Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the render path and the project file format, and [docs/GAP-ANALYSIS.md](docs/GAP-ANALYSIS.md) for how this compares with appscreens, appshots, the app-store-screenshots skill and screenhance.

## Development

```bash
npm test          # 22 tests: renderer determinism, every theme at exact size, export plan, store rules
npm run typecheck
npm run examples  # regenerate the gallery
```

## Known limits

- Bundled fonts are Google's Latin subsets of Inter, Space Grotesk, Instrument Serif, Archivo Black, JetBrains Mono and Manrope, plus Noto Naskh Arabic, Noto Kufi Arabic, Cairo and Tajawal. Other scripts fall back to system fonts and will not match an export exactly.
- The layouts are tuned for portrait phones; tablets and the feature graphic use dedicated landscape compositions.
- Arabic is shaped and read right to left on every run, but the line breaker is still space-based: no Arabic-specific line breaking, kashida justification or Arabic-Indic digit shaping.
- PNG exports carry an alpha channel even though every pixel is opaque; prefer JPEG.

MIT licensed.
