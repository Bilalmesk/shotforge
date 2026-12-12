/**
 * The import path: a screenshot you already have, turned into a screen in a set.
 *
 * Everything here is measured, not guessed. The pixels give the palette, the
 * crop that takes the status bar and the system nav bar off, and the layout
 * bands. The words come from OCR when the machine has a Tesseract binary, and
 * when it does not the read says so instead of inventing copy.
 */
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  THEMES,
  createProject,
  nearestTheme,
  readPixels,
  withWords,
  isPhraseLike,
  type OcrWord,
  type Project,
  type Rgba,
  type ScreenshotRead,
} from '@shotforge/core';
import { registerFonts } from './host.js';

export interface ImportedScreen {
  file: string;
  read: ScreenshotRead;
  /** The cropped screenshot, as a data URL, ready to be a screen's media. */
  media: string;
  /** Verbatim phrases from the screen, biggest type first. */
  phrases: string[];
}

export interface ImportResult {
  project: Project;
  screens: ImportedScreen[];
  /** True when at least one screen got words from OCR. */
  ocr: boolean;
  notes: string[];
}

async function pixelsOf(path: string): Promise<{ img: Rgba; image: any }> {
  const image = await loadImage(path);
  const canvas = createCanvas(image.width, image.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0);
  const data = ctx.getImageData(0, 0, image.width, image.height);
  return { img: { width: image.width, height: image.height, data: data.data }, image };
}

/** True when a Tesseract binary is on this machine. */
export function ocrAvailable(): boolean {
  const probe = spawnSync('tesseract', ['--version'], { encoding: 'utf8' });
  return !probe.error && probe.status === 0;
}

/** OCR a PNG file into words with boxes. Returns null when no binary is available. */
export function ocrWords(pngPath: string): OcrWord[] | null {
  // Sparse text (psm 11) rather than a uniform block: a phone screen is a
  // header, a search field, a list and a footer, not one column of prose.
  const out = spawnSync('tesseract', [pngPath, 'stdout', '--psm', '11', 'tsv'], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  if (out.error || out.status !== 0 || !out.stdout) return null;
  const words: OcrWord[] = [];
  for (const line of out.stdout.split('\n').slice(1)) {
    const cols = line.split('\t');
    if (cols.length < 12) continue;
    const level = Number(cols[0]);
    if (level !== 5) continue;
    const text = cols.slice(11).join('\t').trim();
    if (!text || !/[\p{L}\p{N}]/u.test(text)) continue;
    const conf = Number(cols[10]);
    if (Number.isFinite(conf) && conf < 60) continue;
    words.push({
      text,
      x: Number(cols[6]),
      y: Number(cols[7]),
      w: Number(cols[8]),
      h: Number(cols[9]),
      conf,
      // Tesseract already knows which words are on one line; use its answer
      // instead of guessing from baselines.
      block: Number(cols[2]),
      par: Number(cols[3]),
      line: Number(cols[4]),
    });
  }
  return words;
}

/** Read one screenshot: pixels, crop, palette, and words when OCR is available. */
export async function readScreenshot(path: string, useOcr = true): Promise<ImportedScreen> {
  registerFonts();
  const { img, image } = await pixelsOf(path);
  let read = readPixels(img);

  // Crop the system chrome off before anything is measured again, so the copy
  // and the media are the app, not the phone.
  const cw = img.width - read.crop.left - read.crop.right;
  const ch = img.height - read.crop.top - read.crop.bottom;
  const canvas = createCanvas(cw, ch);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, read.crop.left, read.crop.top, cw, ch, 0, 0, cw, ch);
  const cropped = canvas.getContext('2d').getImageData(0, 0, cw, ch);
  const croppedPixels: Rgba = { width: cw, height: ch, data: cropped.data };

  if (useOcr) {
    const dir = mkdtempSync(join(tmpdir(), 'shotforge-ocr-'));
    const png = join(dir, 'crop.png');
    writeFileSync(png, canvas.encodeSync('png'));
    const words = ocrWords(png);
    if (words) read = withWords(read, words);
    else read = { ...read, notes: [...read.notes, 'no Tesseract binary found, so the words on this screen were not read'] };
  }

  return {
    file: path,
    read,
    media: `data:image/png;base64,${canvas.encodeSync('png').toString('base64')}`,
    phrases: read.phrases,
  };
}

/**
 * Build a project from one or more screenshots.
 *
 * The set is ordered by how much type the screen carries, which is a guess at
 * what the hero screen is; it is reported as a suggestion and the author can
 * reorder. Copy is a verbatim phrase from each screen, or blank.
 */
/**
 * The headline candidate for one screen: the biggest phrase in the header area
 * rather than anything inside a list, because a row of a list ("Oujda Sale")
 * is a piece of the app's data, not its identity.
 */
function headlineFor(screen: ImportedScreen): string {
  const header = screen.read.lines.filter((l) => l.y < screen.read.size.height * 0.25 && isPhraseLike(l.text));
  const pick = [...header].sort((a, b) => b.height - a.height)[0] ?? null;
  if (pick) return pick.text;
  return screen.phrases[0] ?? '';
}

export async function importScreenshots(paths: string[], opts: { name?: string; app?: string; useOcr?: boolean } = {}): Promise<ImportResult> {
  const screens: ImportedScreen[] = [];
  for (const p of paths) screens.push(await readScreenshot(p, opts.useOcr ?? true));

  const notes: string[] = [];
  // A phone app is usually one flat colour behind the content. A theme with a
  // gradient background puts a visible seam behind it, so prefer solid ones.
  const candidates = THEMES.filter((t) => (t.background?.kind ?? 'solid') === 'solid');
  const pool = candidates.length ? candidates : THEMES;
  const theme = nearestTheme(screens[0]!.read, pool.map((t) => ({ id: t.id, palette: { bg: t.palette.bg, ink: t.palette.ink, accent: t.palette.accent } })));
  notes.push(`palette from the screenshot matched the "${theme}" theme`);

  const order = screens
    .map((s, i) => ({ i, weight: (s.read.lines[0]?.height ?? 0) * (s.read.density + 0.1) }))
    .sort((a, b) => b.weight - a.weight)
    .map((o) => o.i);
  const ordered = order.map((i) => screens[i]!);
  if (order.some((v, i) => v !== i)) notes.push('screens reordered by how much type they carry; treat the order as a suggestion');
  notes.push(
    screens.some((s) => s.read.ocr === 'done')
      ? 'copy is quoted from the words on each screen, verbatim; nothing was written about the app'
      : 'no OCR available, so no copy was written: the words on your screen are the one thing this cannot read',
  );

  const project = createProject({
    name: opts.name ?? 'Imported set',
    appName: opts.app ?? 'Your app',
    themeId: theme,
    screens: ordered.map((s) => ({
      themeId: theme,
      layout: 'hero-top' as const,
      media: { src: s.media },
      copy: { en: { headline: headlineFor(s) } },
    })),
  });

  return { project, screens: ordered, ocr: screens.some((s) => s.read.ocr === 'done'), notes };
}
