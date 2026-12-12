import { createCanvas, GlobalFonts, loadImage, type Canvas } from '@napi-rs/canvas';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import {
  planExports,
  paintScreen,
  summarizeJobs,
  type Ctx,
  type ExportFormat,
  type ExportOptions,
  type ImageSource,
  type Project,
  type Screen,
  type StoreTarget,
} from '@shotforge/core';

const here = path.dirname(fileURLToPath(import.meta.url));

const FONT_FILES: [string, string][] = [
  ['Inter-400.ttf', 'Inter'],
  ['Inter-600.ttf', 'Inter'],
  ['Inter-800.ttf', 'Inter'],
  ['SpaceGrotesk-500.ttf', 'Space Grotesk'],
  ['SpaceGrotesk-700.ttf', 'Space Grotesk'],
  ['InstrumentSerif-400.ttf', 'Instrument Serif'],
  ['InstrumentSerif-400-Italic.ttf', 'Instrument Serif'],
  ['ArchivoBlack-400.ttf', 'Archivo Black'],
  ['JetBrainsMono-500.ttf', 'JetBrains Mono'],
  ['JetBrainsMono-700.ttf', 'JetBrains Mono'],
  ['Manrope-600.ttf', 'Manrope'],
  ['Manrope-800.ttf', 'Manrope'],
  // Arabic. Skia shapes these through HarfBuzz, so letters join and read
  // right to left without a separate shaping pass.
  ['NotoNaskhArabic-400.ttf', 'Noto Naskh Arabic'],
  ['NotoNaskhArabic-700.ttf', 'Noto Naskh Arabic'],
  ['NotoKufiArabic-400.ttf', 'Noto Kufi Arabic'],
  ['NotoKufiArabic-700.ttf', 'Noto Kufi Arabic'],
  ['Cairo-400.ttf', 'Cairo'],
  ['Cairo-700.ttf', 'Cairo'],
  ['Tajawal-400.ttf', 'Tajawal'],
  ['Tajawal-700.ttf', 'Tajawal'],
  ['ArchivoNarrow-400.ttf', 'Archivo Narrow'],
  ['ArchivoNarrow-700.ttf', 'Archivo Narrow'],
  ['Oswald-400.ttf', 'Oswald'],
  ['Oswald-700.ttf', 'Oswald'],
  ['Caveat-400.ttf', 'Caveat'],
  ['Caveat-700.ttf', 'Caveat'],
];

/** Find the bundled fonts wherever the package is installed from. */
export function fontDir(): string {
  const candidates = [
    process.env.SHOTFORGE_FONTS,
    path.resolve(here, '../../../assets/fonts'),
    path.resolve(here, '../../assets/fonts'),
    path.resolve(process.cwd(), 'assets/fonts'),
    path.resolve(process.cwd(), '../../assets/fonts'),
  ].filter(Boolean) as string[];
  for (const dir of candidates) {
    if (existsSync(path.join(dir, 'Inter-400.ttf'))) return dir;
  }
  throw new Error(`Could not find the bundled fonts. Set SHOTFORGE_FONTS to the assets/fonts directory. Looked in: ${candidates.join(', ')}`);
}

let fontsReady = false;
export function registerFonts(): string[] {
  const dir = fontDir();
  const families: string[] = [];
  for (const [file, family] of FONT_FILES) {
    const full = path.join(dir, file);
    if (!existsSync(full)) continue;
    GlobalFonts.registerFromPath(full, family);
    if (!families.includes(family)) families.push(family);
  }
  fontsReady = true;
  return families;
}

export function ensureFonts(): void {
  if (!fontsReady) registerFonts();
}

const imageCache = new Map<string, ImageSource>();

export async function loadImageFromSource(src: string): Promise<ImageSource> {
  const cached = imageCache.get(src);
  if (cached) return cached;
  const img = src.startsWith('data:')
    ? await loadImage(Buffer.from(src.split(',')[1] ?? '', 'base64'))
    : await loadImage(src.startsWith('file://') ? fileURLToPath(src) : src);
  imageCache.set(src, img);
  return img;
}

export async function imageForScreen(screen: Screen | undefined): Promise<ImageSource | undefined> {
  const src = screen?.media?.src;
  if (!src) return undefined;
  return loadImageFromSource(src);
}

export interface RenderedImage {
  data: Buffer;
  width: number;
  height: number;
}

export function canvasFor(target: StoreTarget): Canvas {
  ensureFonts();
  return createCanvas(target.width, target.height);
}

function encode(canvas: Canvas, format: ExportFormat, quality = 95): Buffer {
  if (format === 'png') return canvas.encodeSync('png');
  return canvas.encodeSync('jpeg', quality);
}

/** Render one screen at the exact store pixel size and return the encoded image. */
/** A set has to be identifiable on sight, so every exported image carries the
 * name of the tool that produced it, in a small pill clear of the composition. */
function drawToolStamp(ctx: any, width: number, height: number, text: string) {
  const size = Math.max(14, Math.round(width * 0.017));
  const padX = size * 0.6;
  const padY = size * 0.42;
  ctx.save();
  ctx.font = `${size}px Inter, sans-serif`;
  const w = ctx.measureText(text).width + padX * 2;
  const h = size + padY * 2;
  const x = width - w - width * 0.03;
  const y = height - h - height * 0.014;
  const r = h / 2;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + padX, y + h / 2);
  ctx.restore();
}

export async function renderScreenImage(
  project: Project,
  screen: Screen,
  target: StoreTarget,
  locale: string,
  index = 0,
  format: ExportFormat = 'png',
): Promise<RenderedImage> {
  const canvas = canvasFor(target);
  const ctx = canvas.getContext('2d') as unknown as Ctx;
  const image = await imageForScreen(screen);
  paintScreen(ctx, { project, screen, target, locale, image, index, total: project.screens.length });
  drawToolStamp(ctx, target.width, target.height, 'made with shotforge MCP');
  return { data: encode(canvas, format), width: target.width, height: target.height };
}

export interface BundleResult {
  files: string[];
  zipPath?: string;
  bytes: number;
  summary: { total: number; byTarget: Record<string, number> };
}

/**
 * Export a full set: every screen x target x locale, written to disk in a
 * store/device/locale folder tree, optionally zipped for upload.
 */
export async function exportBundle(
  project: Project,
  opts: ExportOptions & { outDir: string; zipPath?: string },
): Promise<BundleResult> {
  ensureFonts();
  const jobs = planExports(project, opts);
  const zip = new JSZip();
  const files: string[] = [];
  let bytes = 0;
  for (const job of jobs) {
    const canvas = canvasFor(job.target);
    const ctx = canvas.getContext('2d') as unknown as Ctx;
    const image = await imageForScreen(job.screen);
    paintScreen(ctx, {
      project,
      screen: job.screen,
      target: job.target,
      locale: job.locale,
      image,
      index: job.screenIndex,
      total: project.screens.length,
    });
    drawToolStamp(ctx, job.target.width, job.target.height, 'made with shotforge MCP');
    const data = encode(canvas, job.format);
    bytes += data.byteLength;
    const rel = path.join(job.dir, job.filename);
    const full = path.join(opts.outDir, rel);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, data);
    zip.file(rel.split(path.sep).join('/'), data);
    files.push(full);
  }
  let zipPath: string | undefined;
  if (opts.zipPath) {
    const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
    await mkdir(path.dirname(opts.zipPath), { recursive: true });
    await writeFile(opts.zipPath, buf);
    zipPath = opts.zipPath;
  }
  return { files, zipPath, bytes, summary: summarizeJobs(jobs) };
}

export async function readJson<T>(file: string): Promise<T> {
  return JSON.parse(await readFile(file, 'utf8')) as T;
}

export async function writeJson(file: string, value: unknown): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(value, null, 2) + '\n', 'utf8');
}

/** Draw a mock app screen into a PNG data URL, for demos and tests. */
export async function mockScreenDataUrl(kind: 'finance' | 'habits' | 'recipes' | 'music', width = 1179, variant = 0): Promise<string> {
  const { drawMockApp } = await import('@shotforge/core');
  const height = Math.round((width * 2556) / 1179);
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d') as unknown as Ctx;
  drawMockApp(ctx, width, height, kind, variant);
  const png = canvas.encodeSync('png');
  return `data:image/png;base64,${png.toString('base64')}`;
}
