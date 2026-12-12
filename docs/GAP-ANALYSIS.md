# What the four references do, and where shotforge aims higher

Read on 12 December 2026. Everything below is from each product's own pages, docs and source.

## appscreens.com

A cloud SaaS. 2,800+ "fully customizable templates" over 200+ template sets and 1,200+ editable layouts, one responsive layout that adapts across iOS and Android in 80+ languages, and direct upload to App Store Connect and Google Play. It ships an MCP so agents can design, localise, export and upload, with previews approved in chat.

Strengths: the most complete product of the four; real upload integration; genuinely many templates; localisation is a first-class feature.

Weaknesses: it is a subscription, it is cloud-only (your unreleased app screenshots are uploaded to their servers), the templates are recognisable stock looks rather than a system you can extend, and there is no way to add your own theme without their editor.

## TheProductArchitect/appshots

A small MIT Next.js app, `output: "export"`, no backend. Canvas API rendering, device frames for iPhone Dynamic Island, Android punch-hole and iPad, solid/gradient/image backgrounds, per-screenshot headline, subtitle, text colour, zoom and vertical position, "apply to all", batch ZIP export at store sizes, GitHub Pages hosting.

Strengths: simple, honest, local, MIT.

Weaknesses: one layout, no theme system, no localisation, no project model worth the name (state lives in the page), no agent surface, and text placement is a single block above the device.

## ParthJadhav/app-store-screenshots

Not a product: a skill that scaffolds a Next.js editor into your repo. It is the most sophisticated of the four. A connected canvas where phones, captions and decorations can span adjacent screenshots, then export crops each screen; an isolated-screen mode for older decks; 18 named visual styles; a Style Lab that shows four complete looks side by side with colour/type/layout/scene locks; locales with RTL guidance; iPhone Duo, iPad, TV, Watch, CarPlay, Mac, Android phone and tablet decks; project state in `app-store-screenshots.json`; autosave through an API route.

Strengths: the connected canvas is a real idea the others lack; style breadth; RTL awareness.

Weaknesses: you have to run a scaffolder and own a Next.js project per screenshot set, the workflow needs a dev server, there is no MCP, and there is no hosted demo you can just open.

## screenhance.com

Play-Store-first generator with a named template gallery (Worn Editorial, Golden Hour, Big Balance, Violet Reset, Encore Cards, After Hours, Prompt Chips, Canopy Guide). Phone and tablet, per-page/size/language export.

Strengths: a tight, tasteful template set; Play-specific.

Weaknesses: Android only, free tier watermarks three exports a month, $6 for a 7-day pass or $12/month, templates are variations on a handful of skeletons, and there is no agent surface or iOS sizes.

## Where shotforge is different

1. **Themes are data, not templates.** A theme is one object: palette, type scale, background recipe, frame finish, decoration list, and a layout id. Adding a theme is adding an object; there is no new component, no CSS, no template editor. That is why the library can grow past thirty-one without the codebase growing.
2. **One renderer for every surface.** The editor preview, the CLI, the ZIP export and the MCP server all call `paintScreen` with the same canvas-2D code. A preview cannot drift from an export, because the preview *is* the export at the target's pixel size.
3. **Layouts, not recolours.** Twelve compositions (hero, cropped device, angled field, poster, floating card, orbits, editorial page, mosaic, duotone panel, fanned stack, lit stage, ribbon). Themes pair one with a palette and a type voice; the same palette across two layouts reads as two designs.
4. **Local-first, no account.** Nothing leaves the machine. Project files are JSON you can commit and hand to an agent.
5. **An agent surface on the same core.** `export_set` in MCP and "Export set as ZIP" in the editor run identical code paths.
6. **Verified sizes with citations.** Each target carries the documentation URL it was checked against, and a test re-validates the store rules.

## What is still behind

- No direct upload to App Store Connect or Play Console (appscreens has it). shotforge stops at a ZIP organised by store/device/language.
- No connected-canvas mode where art spans two screenshots (ParthJadhav has it).
- No RTL shaping: the copy layer flips alignment when a locale is marked RTL, but Arabic and Hebrew need shaping-aware text layout to look native.
- Fewer total templates than appscreens by design: thirty-one themes and twelve layouts, each one looked at rendered before it shipped.
