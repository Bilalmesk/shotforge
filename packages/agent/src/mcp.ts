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
  addScreen,
  createProject,
  demoProject,
  normalizeProject,
  planExports,
  resolveCopy,
  setCopy,
  summarizeJobs,
  validateProject,
  type Project,
} from '@shotforge/core';
import { exportBundle, readJson, registerFonts, renderScreenImage, writeJson } from './host.js';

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

const transport = new StdioServerTransport();
await server.connect(transport);
console.error('shotforge MCP server ready on stdio');
