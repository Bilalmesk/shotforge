# Architecture

## Shape

```
packages/core     project model, theme library, renderer, export planner   (no DOM, no Node)
packages/web      editor + showcase site (Vite, React)                     (browser)
packages/agent    CLI + MCP server + Node canvas host                      (Node)
assets/fonts      six open-source families, bundled
```

`core` depends on nothing but a canvas-2D-shaped interface. That is the whole trick: `Ctx` in `packages/core/src/types.ts` is a structural subset that both `CanvasRenderingContext2D` and `@napi-rs/canvas`'s context satisfy, so the same painter runs in a tab and in a process.

## The render path

```
project + screen + target + locale
        │
        ▼
   buildScene()      resolves theme, palette overrides, locale copy, device, scale unit
        │
        ▼
 paintBackground()   gradient / mesh / grid / dots / waves / paper / rays
 paintDecor()        rings, arcs, blobs, confetti, ticker, stripes, brackets, blocks, grain, vignette
 paintLayout()       one of 12 portrait layouts, or paintLandscape / paintFeatureGraphic
 paintGrain()        deterministic speckle
```

The canvas is created at `target.width x target.height`. Nothing is drawn at preview scale: the editor's stage canvas *is* a 1320x2868 canvas shown smaller with CSS, so what you see is the bitmap that gets exported.

Text is measured, wrapped and shrunk by `fitText`, then drawn with manual letter tracking (canvas has no portable `letterSpacing`). `drawCopy` owns the badge/headline/subhead rhythm so every layout shares one typographic rule.

## The project file

```jsonc
{
  "version": 1,
  "name": "Ledger demo set",
  "app": { "name": "Ledger", "tagline": "..." },
  "themeId": "aurora",
  "device": "iphone-6.9",
  "locales": [{ "code": "en", "label": "English" }],
  "defaultLocale": "en",
  "screens": [
    {
      "id": "scr-...",
      "copy": { "en": { "headline": "...", "subhead": "...", "badge": "..." } },
      "media": { "src": "data:image/png;base64,...", "fit": "cover", "zoom": 1, "offsetY": 0 },
      "themeId": null,          // optional per-screen theme override
      "layout": null            // optional per-screen layout override
    }
  ],
  "settings": { "showFrame": true, "grain": 0.3, "numbering": false }
}
```

Screenshots are embedded as data URLs so a project is one file: commit it, email it, hand it to an agent. `normalizeProject` fills anything missing, so older files keep opening.

## Determinism

Grain, confetti and paper speckle come from a seeded PRNG (`rand(seed)` in `color.ts`), not `Math.random`. Two renders of the same project produce identical bytes, which is what the determinism test asserts. It also means a re-export after a copy tweak changes only what you changed.

## Adding a theme

```ts
// packages/core/src/themes.ts
{
  id: 'mytheme',
  name: 'My Theme',
  mood: 'One line the picker shows.',
  tags: ['light', 'editorial'],
  layout: 'magazine',                       // one of the 12
  palette: { bg, bgAlt, ink, inkMuted, accent, accentAlt, surface, surfaceInk },
  background: { kind: 'paper', colors: ['#...', '#...', '#...'] },
  typography: typo({ heading: { family: 'Instrument Serif', weight: 400 }, size: 112 }),
  frame: { body: '#1d1b18', rim: '#8d8a84', shadow: 'soft', litEdge: true },
  decor: [{ kind: 'grain', opacity: 0.5 }],
}
```

Then `npm run examples` and look at `web/public/gallery/theme-mytheme.jpg`. If it does not look right at export size, it is not done.
