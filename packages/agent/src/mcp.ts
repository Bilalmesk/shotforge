#!/usr/bin/env node
/**
 * Shotforge MCP server.
 *
 * Exposes the same core the editor uses, so an agent can build and export a
 * screenshot set without touching the UI. Runs on stdio.
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  THEMES,
  STORE_TARGETS,
  TARGETS_BY_ID,
  LAYOUT_LABELS,
  STYLES,
  addScreen,
  createProject,
  demoProject,
  fontCatalog,
  normalizeProject,
  paintScreen,
  planExports,
  resolveCopy,
  setCopy,
  summarizeJobs,
  validateProject,
  type Layer,
  type Project,
  type Screen,
} from '@shotforge/core';
import { createCanvas } from '@napi-rs/canvas';
import { loadImageFromSource } from './host.js';
import { exportBundle, readJson, registerFonts, renderScreenImage, writeJson } from './host.js';
import { analyzeProject, improveSet, measureScreenAtShelf, shelfRender } from './shelf.js';
import { importScreenshots } from './import.js';
import { SHELF_WIDTHS, architectSet, readabilityScore } from '@shotforge/core';
import type { ArchitectScreen, ClaimStrength } from '@shotforge/core';

const server = new McpServer({ name: 'shotforge', version: '0.1.0' });

function ok(value: unknown) {
  return { content: [{ type: 'text' as const, text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }] };
}

function fail(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return { content: [{ type: 'text' as const, text: `Error: ${message}` }], isError: true };
}

async function load(file: string): Promise<Project> {
  return normalizeProject(await readJson<Project>(file));
}

function screenAt(project: Project, oneBased: number) {
  const screen = project.screens[oneBased - 1];
  if (!screen) throw new Error(`Screen ${oneBased} does not exist; the project has ${project.screens.length}.`);
  return screen;
}

function summary(project: Project) {
  return {
    name: project.name,
    app: project.app.name,
    theme: project.themeId,
    locales: project.locales.map((l) => l.code),
    screens: project.screens.map((s, i) => ({
      index: i + 1,
      headline: resolveCopy(project, s, project.defaultLocale).headline,
      theme: s.themeId ?? project.themeId,
      layout: s.layout ?? null,
      hasImage: Boolean(s.media?.src),
      locales: Object.keys(s.copy),
    })),
  };
}

server.registerTool(
  'list_themes',
  {
    title: 'List themes',
    description: 'Every theme in the library: id, name, the layout it uses, its mood and tags. Theme ids are what set_theme accepts.',
    inputSchema: {},
  },
  async () =>
    ok({
      count: THEMES.length,
      themes: THEMES.map((t) => ({ id: t.id, name: t.name, layout: t.layout, layoutDescription: LAYOUT_LABELS[t.layout], mood: t.mood, tags: t.tags })),
    }),
);

server.registerTool(
  'list_store_targets',
  {
    title: 'List store targets',
    description: 'Export sizes with exact pixels, the store they belong to, whether the store requires them, and the documentation each size was verified against.',
    inputSchema: {},
  },
  async () =>
    ok({
      targets: STORE_TARGETS.map((t) => ({
        id: t.id,
        label: t.label,
        width: t.width,
        height: t.height,
        store: t.store,
        required: Boolean(t.required),
        notes: t.notes,
        source: t.source,
      })),
    }),
);

server.registerTool(
  'create_project',
  {
    title: 'Create a project',
    description: 'Create a screenshot project file. Returns the path and the screen list. Use add_screen and set_screen_copy to fill it.',
    inputSchema: {
      path: z.string().describe('Where to write the project JSON, e.g. ./shots/ledger.shotforge.json'),
      name: z.string().optional().describe('Project name'),
      app_name: z.string().optional().describe('App name shown on the feature graphic'),
      theme: z.string().optional().describe('Theme id from list_themes (default aurora)'),
      screens: z.number().int().min(1).max(10).optional().describe('How many screens to start with (default 3)'),
    },
  },
  async ({ path: file, name, app_name, theme, screens }) => {
    try {
      const project = createProject({
        name: name ?? 'Untitled screenshots',
        appName: app_name ?? 'Your app',
        themeId: theme ?? 'aurora',
        screens: Array.from({ length: screens ?? 3 }, () => ({})),
      });
      await writeJson(file, project);
      return ok({ path: file, ...summary(project) });
    } catch (error) {
      return fail(error);
    }
  },
);

server.registerTool(
  'demo_project',
  {
    title: 'Write the demo project',
    description: 'Write a filled-in four screen demo project with generated mock app screenshots, useful as a starting point.',
    inputSchema: { path: z.string().describe('Where to write the project JSON') },
  },
  async ({ path: file }) => {
    try {
      const project = demoProject();
      await writeJson(file, project);
      return ok({ path: file, ...summary(project) });
    } catch (error) {
      return fail(error);
    }
  },
);

server.registerTool(
  'get_project',
  {
    title: 'Read a project',
    description: 'Read a project file and return its settings, screens, copy and image status.',
    inputSchema: { path: z.string() },
  },
  async ({ path: file }) => {
    try {
      return ok(summary(await load(file)));
    } catch (error) {
      return fail(error);
    }
  },
);

server.registerTool(
  'add_screen',
  {
    title: 'Add a screen',
    description: 'Append a screen with its copy, and optionally a screenshot image file.',
    inputSchema: {
      path: z.string(),
      headline: z.string().describe('The headline for the new screen'),
      subhead: z.string().optional(),
      badge: z.string().optional(),
      image_path: z.string().optional().describe('Local image file to embed as this screen image'),
      locale: z.string().optional().describe('Locale for the copy (default: the project default)'),
    },
  },
  async ({ path: file, headline, subhead, badge, image_path, locale }) => {
    try {
      const project = await load(file);
      const code = locale ?? project.defaultLocale;
      let next = addScreen(project);
      const index = next.screens.length - 1;
      const target = next.screens[index]!;
      next.screens[index] = setCopy(target, code, { headline, subhead, badge });
      if (image_path) {
        const data = await readFile(image_path);
        const ext = path.extname(image_path).replace('.', '') || 'png';
        next.screens[index] = {
          ...next.screens[index]!,
          media: { src: `data:image/${ext === 'jpg' ? 'jpeg' : ext};base64,${data.toString('base64')}`, fit: 'cover', zoom: 1 },
        };
      }
      await writeJson(file, next);
      return ok({ path: file, screen: index + 1, total: next.screens.length, ...summary(next) });
    } catch (error) {
      return fail(error);
    }
  },
);

server.registerTool(
  'set_screen_copy',
  {
    title: 'Set screen copy',
    description: 'Set the headline, support line, badge, featured statistic or route stops for one screen in one language.',
    inputSchema: {
      path: z.string(),
      screen: z.number().int().min(1).describe('1-based screen number'),
      locale: z.string().optional().describe('Language code; defaults to the project default'),
      headline: z.string().optional(),
      subhead: z.string().optional(),
      badge: z.string().optional(),
      stat: z.string().optional().describe('The statistic a big-number layout features, e.g. "4". Omit to draw none.'),
      stat_label: z.string().optional().describe('What that statistic counts, e.g. "accounts in one view"'),
      stops: z.array(z.string()).max(3).optional().describe('Up to three stop labels for route-style layouts'),
    },
  },
  async ({ path: file, screen, locale, headline, subhead, badge, stat, stat_label, stops }) => {
    try {
      const project = await load(file);
      const target = screenAt(project, screen);
      const code = locale ?? project.defaultLocale;
      const next: Project = {
        ...project,
        screens: project.screens.map((s) =>
          s.id === target.id ? setCopy(s, code, { headline, subhead, badge, stat, statLabel: stat_label, stops }) : s,
        ),
      };
      await writeJson(file, next);
      return ok({ path: file, screen, locale: code, copy: resolveCopy(next, target, code) });
    } catch (error) {
      return fail(error);
    }
  },
);

server.registerTool(
  'set_theme',
  {
    title: 'Set the theme',
    description: 'Set the theme for the whole project, or for one screen when screen is given.',
    inputSchema: {
      path: z.string(),
      theme: z.string().describe('Theme id from list_themes'),
      screen: z.number().int().min(1).optional(),
    },
  },
  async ({ path: file, theme, screen }) => {
    try {
      if (!THEMES.some((t) => t.id === theme)) throw new Error(`Unknown theme "${theme}". Call list_themes for the ids.`);
      const project = await load(file);
      const next: Project = screen
        ? { ...project, screens: project.screens.map((s, i) => (i === screen - 1 ? { ...s, themeId: theme } : s)) }
        : { ...project, themeId: theme, screens: project.screens.map((s) => ({ ...s, themeId: undefined })) };
      await writeJson(file, next);
      return ok({ path: file, theme, screen: screen ?? 'all', layout: THEMES.find((t) => t.id === theme)?.layout });
    } catch (error) {
      return fail(error);
    }
  },
);

server.registerTool(
  'set_locales',
  {
    title: 'Set the languages',
    description: 'Replace the project language list. The first entry becomes the default. Every screen keeps whatever copy it already has for each language.',
    inputSchema: {
      path: z.string(),
      locales: z.array(z.object({ code: z.string(), label: z.string(), rtl: z.boolean().optional() })).min(1),
      default_locale: z.string().optional(),
    },
  },
  async ({ path: file, locales, default_locale }) => {
    try {
      const project = await load(file);
      const codes = locales.map((l) => l.code);
      if (default_locale && !codes.includes(default_locale)) throw new Error(`${default_locale} is not in the list.`);
      const next: Project = {
        ...project,
        locales: locales.map((l) => ({ code: l.code, label: l.label, rtl: l.rtl })),
        defaultLocale: default_locale ?? locales[0]!.code,
      };
      await writeJson(file, next);
      return ok({ path: file, locales: next.locales, defaultLocale: next.defaultLocale });
    } catch (error) {
      return fail(error);
    }
  },
);

server.registerTool(
  'set_layout',
  {
    title: 'Set the layout',
    description: 'Override the composition for one screen, independently of the theme.',
    inputSchema: {
      path: z.string(),
      screen: z.number().int().min(1),
      layout: z.enum(['hero-top', 'hero-bottom', 'split-diagonal', 'poster-type', 'cards-stack', 'orbital', 'magazine', 'grid-tiles', 'duotone-strip', 'tilt-stack', 'spotlight', 'ribbon']),
    },
  },
  async ({ path: file, screen, layout }) => {
    try {
      const project = await load(file);
      const target = screenAt(project, screen);
      const next: Project = {
        ...project,
        screens: project.screens.map((s) => (s.id === target.id ? { ...s, layout } : s)),
      };
      await writeJson(file, next);
      return ok({ path: file, screen, layout, description: LAYOUT_LABELS[layout] });
    } catch (error) {
      return fail(error);
    }
  },
);

server.registerTool(
  'set_palette',
  {
    title: 'Set the palette',
    description: 'Override palette colours on top of the theme, for the whole project or one screen. Pass only the keys you want to change.',
    inputSchema: {
      path: z.string(),
      bg: z.string().optional(),
      bg_alt: z.string().optional(),
      ink: z.string().optional(),
      ink_muted: z.string().optional(),
      accent: z.string().optional(),
      accent_alt: z.string().optional(),
      surface: z.string().optional(),
      surface_ink: z.string().optional(),
      screen: z.number().int().min(1).optional().describe('Apply to one screen instead of the whole project'),
    },
  },
  async ({ path: file, screen, ...colors }) => {
    try {
      const project = await load(file);
      const map: Record<string, string> = {
        bg: 'bg',
        bg_alt: 'bgAlt',
        ink: 'ink',
        ink_muted: 'inkMuted',
        accent: 'accent',
        accent_alt: 'accentAlt',
        surface: 'surface',
        surface_ink: 'surfaceInk',
      };
      const patch: Record<string, string> = {};
      for (const [key, value] of Object.entries(colors)) {
        const mapped = map[key];
        if (value && mapped) patch[mapped] = value as string;
      }
      if (!Object.keys(patch).length) throw new Error('Pass at least one colour.');
      const next: Project = screen
        ? { ...project, screens: project.screens.map((s, i) => (i === screen - 1 ? { ...s, palette: { ...(s.palette ?? {}), ...patch } } : s)) }
        : { ...project, palette: { ...(project.palette ?? {}), ...patch } };
      await writeJson(file, next);
      return ok({ path: file, applied: patch, scope: screen ? `screen ${screen}` : 'project' });
    } catch (error) {
      return fail(error);
    }
  },
);

server.registerTool(
  'import_screenshot',
  {
    title: 'Import a screenshot',
    description: 'Embed a local screenshot image into a screen. The project file stays self-contained.',
    inputSchema: {
      path: z.string(),
      screen: z.number().int().min(1),
      image_path: z.string(),
      fit: z.enum(['cover', 'contain']).optional(),
      zoom: z.number().min(1).max(2).optional(),
    },
  },
  async ({ path: file, screen, image_path, fit, zoom }) => {
    try {
      const project = await load(file);
      const target = screenAt(project, screen);
      const data = await readFile(image_path);
      const ext = path.extname(image_path).replace('.', '') || 'png';
      const src = `data:image/${ext === 'jpg' ? 'jpeg' : ext};base64,${data.toString('base64')}`;
      const next: Project = {
        ...project,
        screens: project.screens.map((s) => (s.id === target.id ? { ...s, media: { src, fit: fit ?? 'cover', zoom: zoom ?? 1 } } : s)),
      };
      await writeJson(file, next);
      return ok({ path: file, screen, bytes: data.byteLength, fit: fit ?? 'cover', zoom: zoom ?? 1 });
    } catch (error) {
      return fail(error);
    }
  },
);

server.registerTool(
  'render_screen',
  {
    title: 'Render one screen',
    description: 'Render one screen at a store target and write a PNG. Returns the exact pixel dimensions written.',
    inputSchema: {
      path: z.string(),
      screen: z.number().int().min(1),
      target: z.string().describe('Target id from list_store_targets'),
      locale: z.string().optional(),
      out_path: z.string().optional().describe('Where to write the PNG (default: next to the project)'),
    },
  },
  async ({ path: file, screen, target, locale, out_path }) => {
    try {
      const storeTarget = TARGETS_BY_ID[target];
      if (!storeTarget) throw new Error(`Unknown target "${target}". Call list_store_targets for the ids.`);
      registerFonts();
      const project = await load(file);
      const targetScreen = screenAt(project, screen);
      const image = await renderScreenImage(project, targetScreen, storeTarget, locale ?? project.defaultLocale, screen - 1);
      const out = out_path ?? path.join(path.dirname(file), `screen-${screen}-${storeTarget.width}x${storeTarget.height}.png`);
      await mkdir(path.dirname(out), { recursive: true });
      await writeFile(out, image.data);
      return ok({ path: out, width: image.width, height: image.height, bytes: image.data.byteLength, target });
    } catch (error) {
      return fail(error);
    }
  },
);

server.registerTool(
  'export_set',
  {
    title: 'Export the whole set',
    description: 'Render every screen for the chosen targets and languages, write them into a store/device/locale folder tree and zip the bundle.',
    inputSchema: {
      path: z.string(),
      out_dir: z.string().describe('Directory for the exported files'),
      targets: z.array(z.string()).optional().describe('Target ids; default is every store target'),
      locales: z.array(z.string()).optional().describe('Language codes; default is the project default'),
      format: z.enum(['jpg', 'png']).optional(),
    },
  },
  async ({ path: file, out_dir, targets, locales, format }) => {
    try {
      registerFonts();
      const project = await load(file);
      const result = await exportBundle(project, {
        outDir: out_dir,
        targets,
        locales,
        format: format ?? 'jpg',
        zipPath: path.join(out_dir, 'shotforge-set.zip'),
      });
      return ok({
        outDir: out_dir,
        zip: result.zipPath,
        images: result.summary.total,
        byTarget: result.summary.byTarget,
        bytes: result.bytes,
        firstFiles: result.files.slice(0, 8),
      });
    } catch (error) {
      return fail(error);
    }
  },
);

server.registerTool(
  'validate_project',
  {
    title: 'Validate a project',
    description: 'Check a project before exporting: missing copy, untranslated screens, screen count limits, and how many images the current settings would produce.',
    inputSchema: {
      path: z.string(),
      targets: z.array(z.string()).optional(),
      locales: z.array(z.string()).optional(),
    },
  },
  async ({ path: file, targets, locales }) => {
    try {
      const project = await load(file);
      const issues = validateProject(project);
      const jobs = planExports(project, { targets, locales });
      return ok({
        clean: !issues.some((i) => i.level === 'error'),
        issues,
        wouldExport: summarizeJobs(jobs),
      });
    } catch (error) {
      return fail(error);
    }
  },
);

// ---------------------------------------------------------------------------
// Composed scenes and the type system
// ---------------------------------------------------------------------------

const layerSchema = z.object({
  kind: z.enum(['text', 'rect', 'ellipse', 'line', 'image', 'device', 'chip']),
  x: z.number().describe('Left edge as a fraction of the canvas width (0..1)'),
  y: z.number().describe('Top edge as a fraction of the canvas height (0..1)'),
  w: z.number().optional().describe('Width as a fraction of the canvas width'),
  h: z.number().optional().describe('Height as a fraction of the canvas height'),
  rotation: z.number().optional().describe('Degrees, clockwise, about the layer centre'),
  opacity: z.number().min(0).max(1).optional(),
  z: z.number().optional().describe('Paint order; lower paints first'),
  anchor: z.enum(['top-left', 'center']).optional(),
  text: z.string().optional(),
  font: z
    .object({
      family: z.enum(['Inter', 'Space Grotesk', 'Instrument Serif', 'Archivo Black', 'JetBrains Mono', 'Manrope', 'Archivo Narrow', 'Oswald', 'Caveat', 'Noto Naskh Arabic', 'Noto Kufi Arabic', 'Cairo', 'Tajawal']).optional(),
      weight: z.number().optional(),
      size: z.number().optional().describe('px at the 1320px reference width'),
      tracking: z.number().optional(),
      lineHeight: z.number().optional(),
      uppercase: z.boolean().optional(),
      italic: z.boolean().optional(),
    })
    .optional(),
  fill: z.string().optional(),
  radius: z.number().optional().describe('Corner radius as a fraction of the shorter side'),
  stroke: z.object({ color: z.string(), width: z.number() }).optional(),
  src: z.string().optional().describe('Image data URL, or a key in the images map'),
  fit: z.enum(['cover', 'contain']).optional(),
  device: z.enum(['iphone-6.9', 'iphone-6.5', 'iphone-5.5', 'ipad-13', 'android-phone', 'android-tablet']).optional(),
  tilt: z.number().optional(),
  frame: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  shadow: z.number().optional(),
});

const deviceSchema = z.object({
  key: z.enum(['iphone-6.9', 'iphone-6.5', 'iphone-5.5', 'ipad-13', 'android-phone', 'android-tablet']).optional(),
  scale: z.number().min(0.2).max(1.6).optional(),
  tilt: z.number().optional(),
  x: z.number().optional().describe('Nudge right, as a fraction of the canvas width'),
  y: z.number().optional().describe('Nudge down, as a fraction of the canvas height'),
  crop: z.number().min(0).max(1).optional().describe('Deliberate bottom crop; 0 keeps the whole device'),
  frame: z.enum(['theme', 'none', 'flat']).optional(),
  show_frame: z.boolean().optional(),
});

server.registerTool(
  'list_styles',
  {
    title: 'List writing styles',
    description:
      'The writing styles a project or screen can use (grotesque, display, serif, condensed, mono, script) with the Latin and Arabic family each pairs, plus every bundled font family and the script it covers.',
    inputSchema: {},
  },
  async () => {
    try {
      return ok({ styles: STYLES, fonts: fontCatalog() });
    } catch (error) {
      return fail(error);
    }
  },
);

server.registerTool(
  'set_style',
  {
    title: 'Set the writing style',
    description:
      'Set the writing style for the project, or for one screen when screen is given. Each style carries its own Arabic family, so Arabic copy keeps the same voice instead of falling back.',
    inputSchema: {
      path: z.string(),
      style: z.enum(['grotesque', 'display', 'serif', 'condensed', 'mono', 'script']).describe('Style id from list_styles'),
      screen: z.number().int().min(1).optional(),
    },
  },
  async ({ path: file, style, screen }) => {
    try {
      const project = await load(file);
      if (!STYLES.some((s) => s.id === style)) throw new Error(`Unknown style "${style}". Call list_styles for the ids.`);
      if (screen == null) {
        await writeJson(file, { ...project, style });
        return ok({ path: file, style, scope: 'project' });
      }
      const target = screenAt(project, screen);
      const next: Project = {
        ...project,
        screens: project.screens.map((s) => (s.id === target.id ? { ...s, style } : s)),
      };
      await writeJson(file, next);
      return ok({ path: file, style, scope: `screen ${screen}` });
    } catch (error) {
      return fail(error);
    }
  },
);

server.registerTool(
  'set_scene_layers',
  {
    title: 'Compose a screen from layers',
    description:
      'Replace a screen with a composed scene: an ordered list of layers (text, rect, ellipse, line, image, device, chip) with their own position, size, rotation, opacity and z-order. Geometry is fractions of the canvas, so it renders correctly at every store size. Setting layers makes the screen stop using its preset layout; pass an empty array to go back to the layout.',
    inputSchema: {
      path: z.string(),
      screen: z.number().int().min(1).describe('1-based screen number'),
      layers: z.array(layerSchema).describe('Layers in paint order'),
    },
  },
  async ({ path: file, screen, layers }) => {
    try {
      const project = await load(file);
      const target = screenAt(project, screen);
      const next: Project = {
        ...project,
        screens: project.screens.map((s) => (s.id === target.id ? { ...s, layers: layers as Layer[] } : s)),
      };
      await writeJson(file, next);
      return ok({ path: file, screen, layers: layers.length, mode: layers.length ? 'composed' : 'layout' });
    } catch (error) {
      return fail(error);
    }
  },
);

server.registerTool(
  'set_background',
  {
    title: 'Set the background',
    description:
      'Set a screen background: a solid colour, a gradient, a pattern (grid, dots, waves, rays, mesh, paper), or an image. Leave screen out to set it for every screen.',
    inputSchema: {
      path: z.string(),
      screen: z.number().int().min(1).optional(),
      kind: z.enum(['solid', 'gradient', 'mesh', 'rays', 'grid', 'dots', 'waves', 'paper']).optional(),
      colors: z.array(z.string()).optional().describe('Hex colours, first to last'),
      angle: z.number().optional().describe('Degrees, 90 = left to right'),
      intensity: z.number().min(0).max(1).optional(),
      pitch: z.number().optional().describe('Grid or dot pitch in reference px'),
      image: z.string().optional().describe('Image data URL drawn over the colours'),
      fit: z.enum(['cover', 'contain']).optional(),
    },
  },
  async ({ path: file, screen, ...bg }) => {
    try {
      const project = await load(file);
      const background = {
        ...(bg.kind ? { kind: bg.kind } : {}),
        ...(bg.colors ? { colors: bg.colors } : {}),
        ...(bg.angle != null ? { angle: bg.angle } : {}),
        ...(bg.intensity != null ? { intensity: bg.intensity } : {}),
        ...(bg.pitch != null ? { pitch: bg.pitch } : {}),
        ...(bg.image ? { image: bg.image } : {}),
        ...(bg.fit ? { fit: bg.fit } : {}),
      };
      const merge = (s: Screen): Screen => ({ ...s, background: { ...(s.background ?? {}), ...background } as Screen['background'] });
      const next: Project =
        screen == null
          ? { ...project, screens: project.screens.map(merge) }
          : (() => {
              const target = screenAt(project, screen);
              return { ...project, screens: project.screens.map((s) => (s.id === target.id ? merge(s) : s)) };
            })();
      await writeJson(file, next);
      return ok({ path: file, scope: screen == null ? 'every screen' : `screen ${screen}`, background });
    } catch (error) {
      return fail(error);
    }
  },
);

server.registerTool(
  'set_device',
  {
    title: 'Set the device',
    description:
      'Per-screen device control: which device, its scale, tilt, nudge and an optional deliberate bottom crop. Leave screen out to set it for every screen.',
    inputSchema: {
      path: z.string(),
      screen: z.number().int().min(1).optional(),
      ...deviceSchema.shape,
    },
  },
  async ({ path: file, screen, ...device }) => {
    try {
      const project = await load(file);
      const spec = {
        ...(device.key ? { key: device.key } : {}),
        ...(device.scale != null ? { scale: device.scale } : {}),
        ...(device.tilt != null ? { tilt: device.tilt } : {}),
        ...(device.x != null ? { x: device.x } : {}),
        ...(device.y != null ? { y: device.y } : {}),
        ...(device.crop != null ? { crop: device.crop } : {}),
        ...(device.frame ? { frame: device.frame } : {}),
        ...(device.show_frame != null ? { showFrame: device.show_frame } : {}),
      };
      const merge = (s: Screen): Screen => ({ ...s, device: { ...(s.device ?? {}), ...spec } as Screen['device'] });
      const next: Project =
        screen == null
          ? { ...project, screens: project.screens.map(merge) }
          : (() => {
              const target = screenAt(project, screen);
              return { ...project, screens: project.screens.map((s) => (s.id === target.id ? merge(s) : s)) };
            })();
      await writeJson(file, next);
      return ok({ path: file, scope: screen == null ? 'every screen' : `screen ${screen}`, device: spec });
    } catch (error) {
      return fail(error);
    }
  },
);

server.registerTool(
  'render_scene',
  {
    title: 'Render a composed scene',
    description:
      'Render a one-off scene without a project file: a background, an optional device, and any layers, at an exact store size. The fastest way to try an idea or to produce a single image an agent designed from scratch.',
    inputSchema: {
      out_path: z.string().describe('Where to write the PNG'),
      target: z.string().describe('Store target id from list_store_targets'),
      app_name: z.string().optional(),
      background: z
        .object({
          kind: z.enum(['solid', 'gradient', 'mesh', 'rays', 'grid', 'dots', 'waves', 'paper']).optional(),
          colors: z.array(z.string()).optional(),
          angle: z.number().optional(),
          intensity: z.number().optional(),
          pitch: z.number().optional(),
        })
        .optional(),
      theme: z.string().optional().describe('Theme id, for palette and frame defaults'),
      layers: z.array(layerSchema).describe('Layers in paint order'),
    },
  },
  async ({ out_path, target, app_name, background, theme, layers }) => {
    try {
      const storeTarget = TARGETS_BY_ID[target];
      if (!storeTarget) throw new Error(`Unknown target "${target}". Call list_store_targets for the ids.`);
      const project = createProject({ name: 'Scene', appName: app_name ?? 'App', themeId: theme ?? 'aurora', screens: [{}] });
      const screen: Screen = {
        ...project.screens[0]!,
        layers: layers as Layer[],
        ...(background ? { background: background as Screen['background'] } : {}),
      };
      const next: Project = { ...project, screens: [screen] };
      const images: Record<string, Awaited<ReturnType<typeof loadImageFromSource>>> = {};
      for (const layer of layers) {
        if (layer.src && !images[layer.src]) images[layer.src] = await loadImageFromSource(layer.src);
      }
      const canvas = createCanvas(storeTarget.width, storeTarget.height);
      paintScreen(canvas.getContext('2d') as never, {
        project: next,
        screen,
        target: storeTarget,
        locale: project.defaultLocale,
        index: 0,
        total: 1,
        images,
      });
      await mkdir(path.dirname(path.resolve(out_path)), { recursive: true });
      await writeFile(out_path, canvas.encodeSync('png'));
      return ok({ path: out_path, width: storeTarget.width, height: storeTarget.height, layers: layers.length });
    } catch (error) {
      return fail(error);
    }
  },
);

// ---------------------------------------------------------------------------
// The shelf test
// ---------------------------------------------------------------------------

const shelfArgs = {
  width: z.number().int().min(80).max(400).optional().describe('Display width in CSS px; defaults to 157, Apple\'s product page at 1000-1319px'),
  locale: z.string().optional(),
  target: z.string().optional().describe('Store target id the screens are designed for; defaults to the project device\'s App Store target'),
};

function targetFor(project: Project, id?: string) {
  if (id) {
    const found = TARGETS_BY_ID[id];
    if (!found) throw new Error(`Unknown target "${id}". Call list_store_targets for the ids.`);
    return found;
  }
  const found = STORE_TARGETS.find((t) => t.device === project.device && t.store !== 'googleplay');
  return found ?? TARGETS_BY_ID['appstore-iphone-6.9']!;
}

server.registerTool(
  'shelf_preview',
  {
    title: 'Render at shelf size',
    description:
      'Render screens at the width a store page actually displays them, so the set can be judged at the size a person sees. Returns the files, their exact size, and the five measurements for each screen. Default width 157px, Apple\'s product page at a 1000-1319px window.',
    inputSchema: {
      path: z.string(),
      out_dir: z.string().optional().describe('Where to write the PNGs; defaults to ./shelf next to the project'),
      screens: z.array(z.number().int().min(1)).optional(),
      ...shelfArgs,
    },
  },
  async ({ path: file, out_dir, screens, width, locale, target }) => {
    try {
      const project = await load(file);
      const storeTarget = targetFor(project, target);
      const w = width ?? SHELF_WIDTHS.appleNarrow;
      const code = locale ?? project.defaultLocale;
      const dir = out_dir ?? path.join(path.dirname(path.resolve(file)), 'shelf');
      await mkdir(dir, { recursive: true });
      const picked = (screens ?? project.screens.map((_, i) => i + 1)).map((n) => n - 1);
      const out = [];
      for (const i of picked) {
        const screen = screenAt(project, i + 1);
        const render = await shelfRender(project, screen, storeTarget, code, w, i);
        const name = `screen-${i + 1}-${w}px.png`;
        await writeFile(path.join(dir, name), render.canvas.encodeSync('png'));
        out.push({ screen: i + 1, path: path.join(dir, name), width: render.target.width, height: render.target.height });
      }
      const analysis = await analyzeProject(project, storeTarget, code, w);
      return ok({ width: w, files: out, scores: analysis.screens.map((s) => ({ screen: s.index, score: s.score })) });
    } catch (error) {
      return fail(error);
    }
  },
);

server.registerTool(
  'analyze_screens',
  {
    title: 'Analyze a set at shelf size',
    description:
      'Measure every screen at the width a store displays it: headline size in arcminutes, contrast against the pixels behind the type, detail inside the device, and copy load. Returns the raw numbers next to each score so they can be argued with.',
    inputSchema: { path: z.string(), ...shelfArgs },
  },
  async ({ path: file, width, locale, target }) => {
    try {
      const project = await load(file);
      const storeTarget = targetFor(project, target);
      const analysis = await analyzeProject(project, storeTarget, locale ?? project.defaultLocale, width ?? SHELF_WIDTHS.appleNarrow);
      return ok(analysis);
    } catch (error) {
      return fail(error);
    }
  },
);

server.registerTool(
  'score_set',
  {
    title: 'Score the set',
    description:
      'The set score: the weakest screen, minus a penalty for a deck whose screens do not hold together. Not an average, because an average hides the one screen nobody can read. Returns the notes that explain the number.',
    inputSchema: { path: z.string(), ...shelfArgs },
  },
  async ({ path: file, width, locale, target }) => {
    try {
      const project = await load(file);
      const storeTarget = targetFor(project, target);
      const analysis = await analyzeProject(project, storeTarget, locale ?? project.defaultLocale, width ?? SHELF_WIDTHS.appleNarrow);
      return ok({ score: analysis.set.score, weakest: analysis.set.weakest, notes: analysis.set.notes, screens: analysis.screens.map((s) => ({ screen: s.index, score: s.score })) });
    } catch (error) {
      return fail(error);
    }
  },
);

server.registerTool(
  'improve_set',
  {
    title: 'Re-compose until it reads',
    description:
      'Search each screen across themes, layouts and shorter copy, keep the candidate that scores best at shelf size, and report the before and after. Writes the improved project to out_path when given, otherwise leaves the file alone and only reports.',
    inputSchema: {
      path: z.string(),
      out_path: z.string().optional().describe('Where to write the improved project; omit to only report'),
      screens: z.array(z.number().int().min(1)).optional(),
      budget: z.number().int().min(20).max(2000).optional().describe('Candidate renders per screen, default 480'),
      ...shelfArgs,
    },
  },
  async ({ path: file, out_path, screens, budget, width, locale, target }) => {
    try {
      const project = await load(file);
      const storeTarget = targetFor(project, target);
      const code = locale ?? project.defaultLocale;
      const w = width ?? SHELF_WIDTHS.appleNarrow;
      const picked = (screens ?? project.screens.map((_, i) => i + 1)).map((n) => n - 1);
      const run = await improveSet(project, storeTarget, code, w, budget ?? 240, picked);
      if (out_path) await writeJson(out_path, run.project);
      return ok({
        before: run.before.score,
        after: run.after.score,
        steps: run.steps.map((s) => ({ screen: s.screen, score: s.before, now: s.after, theme: s.best.themeId, layout: s.best.layout, headline: s.best.headline, tried: s.tried })),
        notes: run.after.notes,
        wrote: out_path ?? null,
      });
    } catch (error) {
      return fail(error);
    }
  },
);

server.registerTool(
  'architect_set',
  {
    title: 'Order a set as a funnel, and say what it cannot do',
    description:
      'Render every screen at the width a store shelf actually paints it, measure what is still readable there, then decide the order from evidence: the hook is the screen with the best combination of shelf legibility and a claim you can defend, proof is the strongest remaining claim, the rest are features. Returns the deck, a copy brief and the evidence for each slot, plus what it dropped and why. When the screens cannot carry a funnel it says so and names what is missing.',
    inputSchema: {
      path: z.string().describe('Project JSON to read'),
      claims: z
        .array(
          z.object({
            screen: z.number().int().min(1).describe('1-based screen position in the project'),
            text: z.string().describe('The claim this screen makes, in your own words'),
            strength: z
              .enum(['strong', 'supported', 'weak', 'none'])
              .describe('strong: the screen proves it. supported: the app does it, the screen shows it in passing. weak: true but the screen barely shows it.'),
          }),
        )
        .optional()
        .describe('The claims you can defend, one per screen'),
      locale: z.string().optional(),
      shelf_width: z.number().int().optional().describe('Shelf width in px, default 230'),
      out_path: z.string().optional().describe('Write the reordered project here'),
    },
  },
  async ({ path: projectPath, claims, locale, shelf_width, out_path }) => {
    try {
      const project = (await readJson(projectPath)) as Project;
      const target = TARGETS_BY_ID[project.device ?? 'appstore-iphone-6.9'] ?? STORE_TARGETS[0]!;
      const width = shelf_width ?? SHELF_WIDTHS.appleWide;
      const loc = locale ?? project.defaultLocale ?? 'en';
      const candidates: ArchitectScreen[] = [];
      for (let i = 0; i < project.screens.length; i++) {
        const screen = project.screens[i]!;
        const { score, metrics } = await measureScreenAtShelf(project, screen, target, loc, width, i);
        const claim = claims?.find((c) => c.screen === i + 1);
        candidates.push({
          index: i + 1,
          label: (screen.copy?.[loc]?.headline || screen.copy?.[project.defaultLocale]?.headline || `screen ${i + 1}`).slice(0, 60),
          shelfScore: readabilityScore(score),
          inkCoverage: metrics.inkCoverage,
          truncated: metrics.truncated,
          claim: claim ? { text: claim.text, strength: claim.strength as ClaimStrength } : undefined,
        });
      }
      const report = architectSet(candidates);
      if (out_path && report.verdict === 'funnel') {
        const reordered: Project = { ...project, screens: report.deck.map((slot: { screenIndex: number }) => project.screens[slot.screenIndex - 1]!) };
        await writeJson(out_path, reordered);
      }
      return ok({ shelf_width: width, screens_measured: candidates.length, ...report, wrote: out_path ?? null });
    } catch (error) {
      return fail(error);
    }
  },
);

server.registerTool(
  'import_screenshots',
  {
    title: 'Start a set from screenshots you already have',
    description:
      'Read real screenshots and build a set from them: the palette comes from the pixels, the status bar and system nav bar are cropped off, the theme is the one closest to the colours found, and each screen starts on a verbatim phrase read off that screen. Needs a Tesseract binary for the words; without one it says so and writes no copy rather than inventing any.',
    inputSchema: {
      files: z.array(z.string()).min(1).describe('Screenshot paths, in the order you think they go'),
      out_path: z.string().optional().describe('Where to write the project JSON'),
      app: z.string().optional().describe('App name for the set'),
      name: z.string().optional().describe('Set name'),
      ocr: z.boolean().optional().describe('Set false to skip OCR and read only the pixels'),
      captions: z
        .array(z.string().optional())
        .optional()
        .describe(
          'Optional caption per screen, aligned with files. Used verbatim as that screen headline: the copy is the author own, and a screen without one falls back to a phrase read off the screen, or to no headline at all.',
        ),
    },
  },
  async ({ files, out_path, app, name, ocr, captions }) => {
    try {
      const result = await importScreenshots(files, { name, app, useOcr: ocr ?? true, captions });
      if (out_path) await writeJson(out_path, result.project);
      return ok({
        wrote: out_path ?? null,
        ocr: result.ocr,
        theme: result.project.themeId,
        notes: result.notes,
        screens: result.screens.map((s, i) => ({
          screen: i + 1,
          file: s.file,
          crop: s.read.crop,
          palette: s.read.palette,
          headline: result.project.screens[i]?.copy.en?.headline ?? '',
          phrases: s.phrases,
          wordsRead: s.read.lines.length,
          bands: s.read.bands.length,
        })),
      });
    } catch (error) {
      return fail(error);
    }
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
console.error('shotforge MCP server ready on stdio');
