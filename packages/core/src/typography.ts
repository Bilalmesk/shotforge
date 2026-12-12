/**
 * The typographic system.
 *
 * One theme is one voice, but a project often needs another: a display poster,
 * a serif editorial, a condensed label. Each style pairs a Latin family with an
 * Arabic family so switching language keeps the same character instead of
 * falling back to boxes.
 *
 * Every family here is bundled under the SIL Open Font License, and every style
 * has both scripts: a style that only works in Latin would break a bilingual
 * screenshot set.
 */
import type { FontFamily, StyleId, TypeStyle } from './types.js';

export interface StylePair {
  id: StyleId;
  label: string;
  /** What it reads as, for the picker. */
  note: string;
  latin: FontFamily;
  arabic: FontFamily;
  /** Weights that exist in both files. */
  weights: number[];
  /** Letterspacing nudges the style wants, in em. */
  tracking: number;
  uppercase?: boolean;
}

export const STYLES: StylePair[] = [
  {
    id: 'grotesque',
    label: 'Grotesque',
    note: 'Neutral workhorse sans. The safe default for product copy.',
    latin: 'Inter',
    arabic: 'Cairo',
    weights: [400, 600, 700, 800],
    tracking: -0.02,
  },
  {
    id: 'display',
    label: 'Display',
    note: 'Heavy poster face for short headlines.',
    latin: 'Archivo Black',
    arabic: 'Cairo',
    weights: [400, 700],
    tracking: -0.035,
  },
  {
    id: 'serif',
    label: 'Serif',
    note: 'Editorial serif, calm and printed.',
    latin: 'Instrument Serif',
    arabic: 'Noto Naskh Arabic',
    weights: [400, 700],
    tracking: -0.02,
  },
  {
    id: 'condensed',
    label: 'Condensed',
    note: 'Narrow and tall, fits a long headline in one line.',
    latin: 'Archivo Narrow',
    arabic: 'Noto Kufi Arabic',
    weights: [400, 700],
    tracking: -0.01,
  },
  {
    id: 'mono',
    label: 'Mono',
    note: 'Technical, timetables and data. Arabic uses Kufi, which reads closest.',
    latin: 'JetBrains Mono',
    arabic: 'Noto Kufi Arabic',
    weights: [400, 700],
    tracking: -0.01,
  },
  {
    id: 'script',
    label: 'Script',
    note: 'Handwritten warmth for a single line. Arabic falls back to Naskh.',
    latin: 'Caveat',
    arabic: 'Noto Naskh Arabic',
    weights: [400, 700],
    tracking: 0,
  },
];

export const STYLES_BY_ID: Record<string, StylePair> = Object.fromEntries(STYLES.map((s) => [s.id, s]));

/** Arabic, Persian, Urdu and their presentation forms. */
const RTL_SCRIPT = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

export function hasRtlScript(text: string): boolean {
  return RTL_SCRIPT.test(text);
}

/**
 * Pick the family for one string. A theme's Latin display face has no Arabic
 * glyphs, so Arabic copy in it would render as empty boxes: the style's Arabic
 * family takes over for that run.
 */
export function familyFor(style: TypeStyle, text: string, arabicFallback?: FontFamily): FontFamily {
  if (!hasRtlScript(text)) return style.font.family;
  const pair = STYLES.find((s) => s.latin === style.font.family);
  return arabicFallback ?? pair?.arabic ?? 'Noto Naskh Arabic';
}

/** Apply a writing style to a theme's type scale, keeping its sizes. */
export function applyStyle(typography: { headline: TypeStyle; subhead: TypeStyle; badge: TypeStyle; scale?: number }, styleId: StyleId | undefined) {
  if (!styleId) return typography;
  const pair = STYLES_BY_ID[styleId];
  if (!pair) return typography;
  const weight = (w: number) => (pair.weights.includes(w) ? w : pair.weights[pair.weights.length - 1]!) as 400 | 500 | 600 | 700 | 800;
  const retune = (style: TypeStyle, scaleSize: number): TypeStyle => ({
    ...style,
    font: { family: pair.latin, weight: weight(style.font.weight) },
    tracking: pair.tracking,
    uppercase: pair.uppercase ?? style.uppercase,
    size: style.size * scaleSize,
  });
  return {
    headline: retune(typography.headline, 1),
    subhead: { ...retune(typography.subhead, 1), uppercase: false },
    badge: retune(typography.badge, 1),
    scale: typography.scale,
  };
}

/** Family list for a picker or an MCP list_fonts call. */
export function fontCatalog(): { family: FontFamily; scripts: string[]; styles: StyleId[] }[] {
  const map = new Map<FontFamily, { scripts: string[]; styles: StyleId[] }>();
  for (const pair of STYLES) {
    for (const [family, script] of [
      [pair.latin, 'latin'],
      [pair.arabic, 'arabic'],
    ] as [FontFamily, string][]) {
      const entry = map.get(family) ?? { scripts: [], styles: [] };
      if (!entry.scripts.includes(script)) entry.scripts.push(script);
      if (!entry.styles.includes(pair.id)) entry.styles.push(pair.id);
      map.set(family, entry);
    }
  }
  return [...map.entries()].map(([family, v]) => ({ family, ...v }));
}
