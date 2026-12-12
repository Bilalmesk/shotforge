#!/usr/bin/env node
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  THEMES,
  STORE_TARGETS,
  TARGETS_BY_ID,
  createProject,
  demoProject,
  normalizeProject,
  planExports,
  summarizeJobs,
  validateProject,
  validateTargets,
  type Project,
  type StoreTarget,
} from '@shotforge/core';
import { createCanvas } from '@napi-rs/canvas';
import { importScreenshots } from './import.js';
import {
  exportBundle,
  mockScreenDataUrl,
  readJson,
  registerFonts,
  renderScreenImage,
  writeJson,
  type RenderedImage,
} from './host.js';

const args = process.argv.slice(2);
const command = args[0] ?? 'help';

function flag(name: string, fallback?: string): string | undefined {
  const i = args.indexOf(`--${name}`);
  if (i === -1) return fallback;
  return args[i + 1] ?? fallback;
}

function list(name: string): string[] | undefined {
  const raw = flag(name);
  return raw ? raw.split(',').map((s) => s.trim()).filter(Boolean) : undefined;
}

async function loadProject(file: string): Promise<Project> {
  return normalizeProject(await readJson<Project>(file));
}

async function writeImage(dir: string, name: string, img: RenderedImage): Promise<string> {
  const full = path.join(dir, name);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, img.data);
  return full;
}

async function cmdRender(): Promise<void> {
  const projectPath = flag('project');
  if (!projectPath) throw new Error('render needs --project <file.json>');
  const project = await loadProject(projectPath);
  const outDir = flag('out', 'out') as string;
  const result = await exportBundle(project, {
    outDir,
    targets: list('targets'),
    locales: list('locales'),
    format: (flag('format', 'jpg') as 'jpg' | 'png'),
    zipPath: flag('zip') ?? path.join(outDir, 'shotforge-set.zip'),
  });
  console.log(`Rendered ${result.summary.total} images (${Math.round(result.bytes / 1024)} KB) into ${outDir}`);
  for (const [target, count] of Object.entries(result.summary.byTarget)) console.log(`  ${target}: ${count}`);
  if (result.zipPath) console.log(`Bundle: ${result.zipPath}`);
}

async function cmdNew(): Promise<void> {
  const out = flag('out', 'shotforge-project.json') as string;
  const project = createProject({
    name: flag('name', 'New screenshot set'),
    appName: flag('app', 'Your app'),
    themeId: flag('theme', 'aurora'),
  });
  await writeJson(out, project);
  console.log(`Wrote ${out} with ${project.screens.length} screens using the ${project.themeId} theme.`);
}

async function cmdThemes(): Promise<void> {
  for (const theme of THEMES) {
    console.log(`${theme.id.padEnd(15)} ${theme.name.padEnd(16)} ${theme.layout.padEnd(15)} ${theme.mood}`);
  }
}

async function cmdTargets(): Promise<void> {
  for (const t of STORE_TARGETS) {
    console.log(`${t.id.padEnd(24)} ${String(t.width).padStart(5)}x${String(t.height).padEnd(5)} ${t.store.padEnd(11)} ${t.required ? 'required' : ''}`);
  }
  const issues = validateTargets();
  if (issues.length) console.log('Spec issues:', issues);
}

async function cmdValidate(): Promise<void> {
  const projectPath = flag('project');
  if (!projectPath) throw new Error('validate needs --project <file.json>');
  const project = await loadProject(projectPath);
  const issues = validateProject(project);
  const jobs = planExports(project, { targets: list('targets'), locales: list('locales') });
  if (!issues.length) console.log('Project is clean.');
  for (const issue of issues) console.log(`${issue.level.toUpperCase()}: ${issue.message}`);
  console.log(`${summarizeJobs(jobs).total} images would be exported.`);
  process.exitCode = issues.some((i) => i.level === 'error') ? 1 : 0;
}

/** Build the site gallery: one image per theme plus three full sets. */
async function cmdImport(): Promise<void> {
  const out = flag('out');
  const files = args.slice(1).filter((a) => !a.startsWith('--') && a !== out);
  if (!out || files.length === 0) throw new Error('import needs --out <project.json> and at least one screenshot path');
  const result = await importScreenshots(files, {
    name: flag('name'),
    app: flag('app'),
    useOcr: !args.includes('--no-ocr'),
  });
  await writeJson(out, result.project);
  console.log(`theme      ${result.project.themeId}`);
  for (const [i, s] of result.screens.entries()) {
    const words = s.read.lines.length;
    console.log(`screen ${i + 1}   ${path.basename(s.file)}  crop top ${s.read.crop.top} bottom ${s.read.crop.bottom}  ${words} words  headline "${result.project.screens[i]?.copy.en?.headline ?? ''}"`);
  }
  for (const note of result.notes) console.log(`note       ${note}`);
  console.log(`wrote      ${out}`);
}

async function cmdExamples(): Promise<void> {
  const outDir = flag('out', 'web/public/gallery') as string;
  await mkdir(outDir, { recursive: true });
  const families = registerFonts();
  console.log(`Fonts: ${families.join(', ')}`);

  const project = demoProject();
  project.screens[0]!.media = { src: await mockScreenDataUrl('finance', 720), fit: 'cover', zoom: 1 };
  project.screens[1]!.media = { src: await mockScreenDataUrl('habits', 720), fit: 'cover', zoom: 1 };
  project.screens[2]!.media = { src: await mockScreenDataUrl('music', 720), fit: 'cover', zoom: 1 };
  project.screens[3]!.media = { src: await mockScreenDataUrl('recipes', 720), fit: 'cover', zoom: 1 };
  await writeJson('examples/demo-project.json', project);

  // The gallery is a preview: render the real layouts at a smaller size instead
  // of shipping 11 MB of full-res images.
  const target: StoreTarget = {
    id: 'gallery',
    store: 'universal',
    label: 'Gallery preview',
    width: 720,
    height: 1280,
    device: 'android-phone',
    orientation: 'portrait',
    source: 'Shotforge',
  };
  const setTarget: StoreTarget = { ...target, width: 480, height: 853 };
  const themes: { id: string; name: string; mood: string; tags: string[]; layout: string; image: string }[] = [];
  for (const theme of THEMES) {
    const themed: Project = { ...project, themeId: theme.id };
    const screen = themed.screens[0]!;
    const img = await renderScreenImage(themed, screen, target, 'en', 0, 'jpg');
    const name = `theme-${theme.id}.jpg`;
    await writeImage(outDir, name, img);
    themes.push({ id: theme.id, name: theme.name, mood: theme.mood, tags: theme.tags, layout: theme.layout, image: `gallery/${name}` });
    console.log(`  ${theme.id}`);
  }

  const setThemes = ['aurora', 'paperlight', 'neongrid', 'sunsetbloom'];
  const sets: { theme: string; name: string; images: string[] }[] = [];
  for (const id of setThemes) {
    const themed: Project = { ...project, themeId: id };
    const images: string[] = [];
    for (let i = 0; i < themed.screens.length; i++) {
      const img = await renderScreenImage(themed, themed.screens[i]!, setTarget, 'en', i, 'jpg');
      const name = `set-${id}-${i + 1}.jpg`;
      await writeImage(outDir, name, img);
      images.push(`gallery/${name}`);
    }
    sets.push({ theme: id, name: THEMES.find((t) => t.id === id)?.name ?? id, images });
  }

  const fg = await renderScreenImage(project, project.screens[0]!, TARGETS_BY_ID['play-feature-graphic']!, 'en', 0);
  await writeImage(outDir, 'feature-graphic.png', fg);

  const heroTarget: StoreTarget = { ...target, width: 900, height: 1600 };
  const iphone = await renderScreenImage({ ...project, themeId: 'midnightstage' }, project.screens[0]!, heroTarget, 'en', 0, 'jpg');
  await writeImage(outDir, 'hero-appstore.jpg', iphone);

  const manifest = {
    generatedAt: new Date().toISOString(),
    themes,
    sets,
    hero: 'gallery/hero-appstore.jpg',
    featureGraphic: 'gallery/feature-graphic.png',
    targets: STORE_TARGETS.map((t) => ({ id: t.id, label: t.label, width: t.width, height: t.height, store: t.store, source: t.source })),
  };
  await writeFile(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(`Gallery written to ${outDir}`);
  void createCanvas;
}

function help(): void {
  console.log(`shotforge - App Store and Google Play screenshots at exact store pixels

  shotforge new       --out project.json [--name "Set name"] [--app "App"] [--theme aurora]
  shotforge render    --project project.json [--out dir] [--targets a,b] [--locales en,es] [--format jpg|png] [--zip path]
  shotforge validate  --project project.json
  shotforge themes
  shotforge targets
  shotforge import    --out project.json shot1.png [shot2.png ...] [--app "App"] [--no-ocr]
  shotforge examples  [--out web/public/gallery]
  shotforge mcp       (starts the MCP server on stdio)
`);
}

async function main(): Promise<void> {
  switch (command) {
    case 'render':
      await cmdRender();
      break;
    case 'new':
      await cmdNew();
      break;
    case 'themes':
      await cmdThemes();
      break;
    case 'targets':
      await cmdTargets();
      break;
    case 'validate':
      await cmdValidate();
      break;
    case 'import':
      await cmdImport();
      break;
    case 'examples':
      await cmdExamples();
      break;
    default:
      help();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
