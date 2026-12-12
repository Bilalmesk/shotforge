/**
 * Reading a screenshot you already have.
 *
 * The job here is to look at real pixels and report what is actually there:
 * the colours, where the app content starts and stops (so a status bar or a
 * system nav bar can come off), how the screen is laid out, and - when an OCR
 * pass hands us the words - which of them are the big ones.
 *
 * What it never does is describe the app. Nothing here decides what a product
 * "does"; it can only report pixels and quote words that were on the screen.
 * Copy suggestions are therefore verbatim phrases from the screenshot, and the
 * docs say so, because inventing a claim about someone's app is worse than
 * saying nothing.
 */
import { contrastRatio, luminance, toHex } from './color.js';
import type { Rgba } from './shelf.js';

export interface OcrWord {
  text: string;
  /** Box in the coordinate space of the image the OCR ran on. */
  x: number;
  y: number;
  w: number;
  h: number;
  conf?: number;
  /** Tesseract's own grouping, when the OCR pass provides it. */
  block?: number;
  par?: number;
  line?: number;
}

export interface CropBox {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface PaletteRead {
  background: string;
  surface: string;
  ink: string;
  accent: string;
  accentAlt: string;
  /** True when the screenshot is mostly dark, so themes are picked to match. */
  dark: boolean;
}

export interface TextLine {
  text: string;
  /** Median glyph height in px on the image OCR ran on. */
  height: number;
  /** Share of the image width the line spans, 0..1. */
  widthShare: number;
  y: number;
}

export interface ScreenshotRead {
  size: { width: number; height: number };
  crop: CropBox;
  palette: PaletteRead;
  /** Ink coverage inside the crop, 0..1. */
  density: number;
  /** Runs of content separated by blank space, top to bottom. */
  bands: { y: number; height: number; density: number }[];
  /** OCR lines, largest type first. Empty when no OCR pass ran. */
  lines: TextLine[];
  /** Verbatim phrases lifted from the screenshot, biggest type first. */
  phrases: string[];
  ocr: 'done' | 'unavailable';
  notes: string[];
}

function px(img: Rgba, x: number, y: number): [number, number, number] {
  const i = (y * img.width + x) * 4;
  return [img.data[i]!, img.data[i + 1]!, img.data[i + 2]!];
}

function quantize(c: [number, number, number]): string {
  // 5 bits per channel: enough to tell two greys apart, few enough that a
  // photograph of a gradient does not produce ten thousand "colours".
  return toHex([c[0] & 0xf8, c[1] & 0xf8, c[2] & 0xf8]);
}

function saturation(c: [number, number, number]): number {
  const max = Math.max(...c);
  const min = Math.min(...c);
  return max === 0 ? 0 : (max - min) / max;
}

/** Most common quantized colours inside a region, biggest first. */
function colourCensus(img: Rgba, box: CropBox, step = 2): { hex: string; rgb: [number, number, number]; count: number }[] {
  const counts = new Map<string, { rgb: [number, number, number]; count: number }>();
  const y0 = Math.max(0, box.top);
  const y1 = Math.min(img.height, img.height - box.bottom);
  const x0 = Math.max(0, box.left);
  const x1 = Math.min(img.width, img.width - box.right);
  for (let y = y0; y < y1; y += step) {
    for (let x = x0; x < x1; x += step) {
      const c = px(img, x, y);
      const k = quantize(c);
      const hit = counts.get(k);
      if (hit) hit.count++;
      else counts.set(k, { rgb: [c[0] & 0xf8, c[1] & 0xf8, c[2] & 0xf8], count: 1 });
    }
  }
  return [...counts.entries()]
    .map(([hex, v]) => ({ hex, rgb: v.rgb, count: v.count }))
    .sort((a, b) => b.count - a.count);
}

/** Per-row ink coverage against a background colour. */
function rowInk(img: Rgba, box: CropBox, bg: [number, number, number]): number[] {
  const rows: number[] = [];
  const y0 = Math.max(0, box.top);
  const y1 = Math.min(img.height, img.height - box.bottom);
  const x0 = Math.max(0, box.left);
  const x1 = Math.min(img.width, img.width - box.right);
  const bgL = luminance(toHex(bg));
  for (let y = y0; y < y1; y++) {
    let ink = 0;
    let n = 0;
    for (let x = x0; x < x1; x += 2) {
      const c = px(img, x, y);
      n++;
      if (Math.abs(luminance(toHex(c)) - bgL) > 0.045) ink++;
    }
    rows.push(n ? ink / n : 0);
  }
  return rows;
}

/** Runs of rows that carry ink, with the blank rows dropped. */
function runs(rows: number[], minDensity: number, minGap: number): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  let start = -1;
  let gap = 0;
  for (let i = 0; i < rows.length; i++) {
    const on = rows[i]! >= minDensity;
    if (on) {
      if (start < 0) start = i;
      gap = 0;
    } else if (start >= 0) {
      gap++;
      if (gap >= minGap) {
        out.push({ start, end: i - gap });
        start = -1;
        gap = 0;
      }
    }
  }
  if (start >= 0) out.push({ start, end: rows.length - 1 });
  return out;
}

function uniformEdge(img: Rgba, side: 'left' | 'right', depth: number): boolean {
  const x = side === 'left' ? depth : img.width - 1 - depth;
  const first = px(img, x, 0);
  for (let y = 0; y < img.height; y += 3) {
    const c = px(img, x, y);
    if (Math.abs(c[0] - first[0]) + Math.abs(c[1] - first[1]) + Math.abs(c[2] - first[2]) > 12) return false;
  }
  return true;
}

/**
 * Read the pixels: palette, the crop that takes the system chrome off, and the
 * shape of the screen.
 */
export function readPixels(img: Rgba): ScreenshotRead {
  const notes: string[] = [];
  const full: CropBox = { top: 0, bottom: 0, left: 0, right: 0 };

  // A framed mockup has a flat border. Take it off only when it is genuinely
  // uniform, so a full-bleed screenshot keeps every pixel.
  let left = 0;
  let right = 0;
  const maxBezel = Math.round(img.width * 0.08);
  while (left < maxBezel && uniformEdge(img, 'left', left)) left++;
  while (right < maxBezel && uniformEdge(img, 'right', right)) right++;
  if (left > 4 || right > 4) {
    if (Math.abs(left - right) > Math.max(6, img.width * 0.02)) {
      left = 0;
      right = 0;
    } else {
      notes.push(`trimmed a ${Math.max(left, right)}px flat border on the sides`);
    }
  }

  const census = colourCensus(img, full);
  const background = census[0]!;
  const bg = background.rgb;
  const rows = rowInk(img, full, bg);
  const H = rows.length;
  const gapRows = Math.max(6, Math.round(H * 0.012));

  // Status bar: a short cluster of ink in the top few percent, followed by a
  // real gap. The gap is what makes it safe: without one, the screen itself
  // starts at the top and nothing is trimmed.
  let top = 0;
  const topRuns = runs(rows, 0.004, gapRows);
  const firstRun = topRuns[0];
  if (firstRun && firstRun.start < H * 0.05 && firstRun.end < H * 0.09) {
    const next = topRuns[1];
    const gapAfter = next ? next.start - firstRun.end : H;
    if (gapAfter >= gapRows * 1.5) {
      top = firstRun.end + Math.round(H * 0.004);
      notes.push(`trimmed ${top}px of status bar`);
    }
  }

  // System nav bar: the mirror case at the bottom.
  let bottom = 0;
  const lastRun = topRuns[topRuns.length - 1];
  if (lastRun && lastRun.end > H * 0.9 && lastRun.start > H * 0.87) {
    const prev = topRuns[topRuns.length - 2];
    const gapBefore = prev ? lastRun.start - prev.end : H;
    if (gapBefore >= gapRows * 1.5) {
      bottom = H - lastRun.start + Math.round(H * 0.004);
      notes.push(`trimmed ${bottom}px of system navigation bar`);
    }
  }
  if (top === 0 && bottom === 0) notes.push('no system chrome found, the screenshot is used as-is');

  const crop: CropBox = { top, bottom, left, right };

  // Palette from the cropped content only, so a black status bar cannot decide
  // the background colour.
  const inner = colourCensus(img, crop);
  const bgInner = inner[0]!;
  const inkPick = inner
    .slice(0, 40)
    .filter((c) => contrastRatio(c.hex, bgInner.hex) > 2.2)
    .sort((a, b) => contrastRatio(b.hex, bgInner.hex) - contrastRatio(a.hex, bgInner.hex))[0];
  const accentPicks = inner
    .slice(0, 120)
    .filter((c) => saturation(c.rgb) > 0.22 && luminance(c.hex) > 0.06 && luminance(c.hex) < 0.92)
    .sort((a, b) => saturation(b.rgb) * b.count - saturation(a.rgb) * a.count);
  const accent = accentPicks[0] ?? inkPick ?? bgInner;
  const accentAlt = accentPicks.find((c) => c.hex !== accent.hex) ?? accent;
  const surfacePick =
    inner.slice(0, 40).find((c) => c.hex !== bgInner.hex && contrastRatio(c.hex, bgInner.hex) < 1.6 && c.count > 40) ?? bgInner;

  const palette: PaletteRead = {
    background: bgInner.hex,
    surface: surfacePick.hex,
    ink: (inkPick ?? bgInner).hex,
    accent: accent.hex,
    accentAlt: accentAlt.hex,
    dark: luminance(bgInner.hex) < 0.35,
  };

  // Content bands inside the crop, used to describe the layout without words.
  const contentRows = rowInk(img, crop, bgInner.rgb);
  const bands = runs(contentRows, 0.01, Math.max(8, Math.round(H * 0.02))).map((r) => ({
    y: r.start,
    height: r.end - r.start + 1,
    density: contentRows.slice(r.start, r.end + 1).reduce((a, b) => a + b, 0) / Math.max(1, r.end - r.start + 1),
  }));
  const density = contentRows.length ? contentRows.reduce((a, b) => a + b, 0) / contentRows.length : 0;

  return {
    size: { width: img.width, height: img.height },
    crop,
    palette,
    density,
    bands,
    lines: [],
    phrases: [],
    ocr: 'unavailable',
    notes,
  };
}

/**
 * Fold an OCR pass into the read. Words are grouped into lines by their
 * vertical position, and the lines are sorted by type size, which is how the
 * biggest words on a screen become the headline candidates.
 */
export function withWords(read: ScreenshotRead, words: OcrWord[]): ScreenshotRead {
  const usable = words.filter((w) => w.text.trim().length > 0 && (w.conf ?? 100) > 45);
  if (!usable.length) {
    return { ...read, ocr: 'done', notes: [...read.notes, 'OCR ran and found no words it was confident about'] };
  }
  // Prefer the OCR engine's own line numbers: it already knows where a line
  // ends, which a baseline guess gets wrong the moment two columns sit level.
  const hasIds = usable.every((w) => typeof w.block === 'number' && typeof w.line === 'number');
  const keyOf = (w: OcrWord) => (hasIds ? `${w.block}:${w.par}:${w.line}` : '');
  const groups: OcrWord[][] = [];
  const byKey = new Map<string, OcrWord[]>();
  for (const w of [...usable].sort((a, b) => a.y - b.y || a.x - b.x)) {
    if (hasIds) {
      const k = keyOf(w);
      const g = byKey.get(k);
      if (g) g.push(w);
      else {
        const made = [w];
        byKey.set(k, made);
        groups.push(made);
      }
    } else {
      const g = groups[groups.length - 1];
      const cy = w.y + w.h / 2;
      if (g) {
        const gc = g.reduce((a, b) => a + b.y + b.h / 2, 0) / g.length;
        const gh = g.reduce((a, b) => a + b.h, 0) / g.length;
        if (Math.abs(cy - gc) < Math.max(6, gh * 0.6)) {
          g.push(w);
          continue;
        }
      }
      groups.push([w]);
    }
  }
  const lines: TextLine[] = groups
    .map((g) => {
      const ordered = [...g].sort((a, b) => a.x - b.x);
      const heights = ordered.map((w) => w.h).sort((a, b) => a - b);
      const height = heights[Math.floor(heights.length / 2)]!;
      const x0 = Math.min(...ordered.map((w) => w.x));
      const x1 = Math.max(...ordered.map((w) => w.x + w.w));
      return {
        text: ordered.map((w) => w.text).join(' ').replace(/\s+/g, ' ').trim(),
        height,
        widthShare: (x1 - x0) / read.size.width,
        y: Math.min(...ordered.map((w) => w.y)),
      };
    })
    .filter((l) => l.text.length > 0);

  const bySize = [...lines].sort((a, b) => b.height - a.height);
  // Verbatim phrases only, and only lines that could carry a headline: a clock
  // time or a train number is the biggest type on plenty of screens, and
  // offering "06:10" as a headline would be nonsense.
  const phrases = bySize
    .filter((l) => isPhraseLike(l.text) && l.text.split(/\s+/).length <= 9 && l.text.length >= 3)
    .map((l) => l.text)
    .filter((t, i, all) => all.indexOf(t) === i)
    .slice(0, 8);

  return { ...read, lines, phrases, ocr: 'done' };
}

/** A line that could be a headline, rather than a value the app displays. */
export function isPhraseLike(text: string): boolean {
  const t = text.trim();
  if (!/[\p{L}]/u.test(t)) return false;
  // Times, prices, counts and ids: letters are what make a phrase a phrase.
  if (/^[\d\s:.,\-+$%()]+$/.test(t)) return false;
  if (/^\d{1,2}[:.]\d{2}/.test(t)) return false;
  const words = t.split(/\s+/).filter(Boolean);
  if (words.length === 1 && t.length < 4) return false;
  return true;
}

/** The theme whose palette is closest to what the screenshot actually uses. */
export function nearestTheme(
  read: ScreenshotRead,
  themes: { id: string; palette: { bg: string; ink: string; accent: string } }[],
): string {
  let best = themes[0]?.id ?? 'aurora';
  let bestScore = Infinity;
  for (const t of themes) {
    const bgGap = Math.abs(luminance(t.palette.bg) - luminance(read.palette.background));
    const inkGap = Math.abs(luminance(t.palette.ink) - luminance(read.palette.ink));
    const accentGap = colourGap(t.palette.accent, read.palette.accent);
    const score = bgGap * 2 + inkGap + accentGap * 1.6;
    if (score < bestScore) {
      bestScore = score;
      best = t.id;
    }
  }
  return best;
}

function colourGap(a: string, b: string): number {
  const pa = [parseInt(a.slice(1, 3), 16), parseInt(a.slice(3, 5), 16), parseInt(a.slice(5, 7), 16)];
  const pb = [parseInt(b.slice(1, 3), 16), parseInt(b.slice(3, 5), 16), parseInt(b.slice(5, 7), 16)];
  return (Math.abs(pa[0]! - pb[0]!) + Math.abs(pa[1]! - pb[1]!) + Math.abs(pa[2]! - pb[2]!)) / (3 * 255);
}
