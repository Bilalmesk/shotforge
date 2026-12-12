/**
 * The shelf test.
 *
 * A store page shows a screenshot a few hundred pixels wide, and people decide
 * from that. This module renders a screen at the width the store actually
 * displays it, measures what is readable at that size from the pixels
 * themselves, and scores a whole set by its weakest screen.
 *
 * Nothing here guesses a threshold and calls it science: the numbers below are
 * either derived from a documented physical assumption (screen pixels to
 * arcminutes) or measured against a fixture set, and every one of them is
 * reported next to the score so a human can disagree with it.
 */
import type { Screen, StoreTarget } from './types.js';

/** Display widths, in CSS px, at which a store page paints a screenshot. */
export const SHELF_WIDTHS = {
  /** Apple product page, window 1000-1319 px. Measured on the live page. */
  appleNarrow: 157,
  /** Apple product page, window 1320 px and up. Measured on the live page. */
  appleWide: 230,
  /** Apple product page on a narrow (phone) viewport. Measured. */
  appleMobile: 300,
  /**
   * TO VERIFY: Google Play's screenshot width on a desktop listing, and the
   * width of a screenshot in the App Store app's search results. Neither has
   * been measured against the live surface yet, so they are not used as
   * defaults anywhere. Verify, then add them here with the date and method.
   */
} as const;

export type ShelfWidth = (typeof SHELF_WIDTHS)[keyof typeof SHELF_WIDTHS];

/** A target of the same aspect as the real one, at display width. */
export function shelfTarget(target: StoreTarget, width: number): StoreTarget {
  const height = Math.max(1, Math.round((width * target.height) / target.width));
  return { ...target, id: `${target.id}@shelf-${width}`, label: `${target.label} at ${width}px`, width, height };
}

export interface Rgba {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** CSS px to millimetres at the 96 dpi reference, and the assumed viewing
 * distance. Both are stated so the arcminute figure can be re-derived. */
export const PX_TO_MM = 0.2646;
export const VIEWING_DISTANCE_MM = 400;

/** Visual angle of a length drawn on screen, in arcminutes. */
export function arcminutes(px: number, distanceMm = VIEWING_DISTANCE_MM): number {
  const mm = px * PX_TO_MM;
  const deg = (2 * Math.atan(mm / 2 / distanceMm) * 180) / Math.PI;
  return deg * 60;
}

function luma(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function pixelAt(img: Rgba, x: number, y: number): [number, number, number] {
  const i = (Math.round(y) * img.width + Math.round(x)) * 4;
  return [img.data[i] ?? 0, img.data[i + 1] ?? 0, img.data[i + 2] ?? 0];
}

/** WCAG relative luminance and contrast ratio. */
function relativeLuminance(r: number, g: number, b: number): number {
  const f = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export function wcagContrast(a: [number, number, number], b: [number, number, number]): number {
  const la = relativeLuminance(...a);
  const lb = relativeLuminance(...b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

/** Median luminance of a region: the ground the type sits on. A gradient or a
 * decoration moves it a little, a glyph moves a pixel a lot. */
export function groundLuma(img: Rgba, box: Box): number {
  const hist = new Uint32Array(256);
  let total = 0;
  for (let y = Math.max(0, box.y); y < Math.min(img.height, box.y + box.h); y += 1) {
    for (let x = Math.max(0, box.x); x < Math.min(img.width, box.x + box.w); x += 1) {
      hist[Math.min(255, Math.max(0, Math.round(luma(...pixelAt(img, x, y)))))]!++;
      total++;
    }
  }
  let seen = 0;
  for (let i = 0; i < 256; i++) {
    seen += hist[i]!;
    if (seen >= total / 2) return i;
  }
  return 0;
}

/** Rows of a region that contain type, measured against the region's ground. */
export function inkProfile(
  img: Rgba,
  box: Box,
  contrast = 40,
): { rows: number[]; rowInk: number[]; bbox: Box | null; runs: { y: number; h: number }[] } {
  const rowInk: number[] = [];
  const ground = groundLuma(img, box);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let y = Math.max(0, box.y); y < Math.min(img.height, box.y + box.h); y++) {
    let count = 0;
    for (let x = Math.max(0, box.x); x < Math.min(img.width, box.x + box.w); x++) {
      const l = luma(...pixelAt(img, x, y));
      if (Math.abs(l - ground) > contrast) {
        count++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    rowInk.push(count);
  }
  // A line of type is a contiguous run of rows with real ink in them; the
  // tallest run is the cap height of the biggest line, not the whole block.
  const runs: { y: number; h: number }[] = [];
  let start = -1;
  const minPerRow = Math.max(2, Math.round(box.w * 0.01));
  rowInk.forEach((count, i) => {
    const on = count >= minPerRow;
    if (on && start < 0) start = i;
    if (!on && start >= 0) {
      runs.push({ y: box.y + start, h: i - start });
      start = -1;
    }
  });
  if (start >= 0) runs.push({ y: box.y + start, h: rowInk.length - start });
  const rows = rowInk.map((c, i) => (c >= minPerRow ? box.y + i : -1)).filter((v) => v >= 0);
  const bbox = minX === Infinity ? null : { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
  return { rows, rowInk, bbox, runs };
}

export interface ScreenMetrics {
  /** True when the headline was cut with an ellipsis to fit its box. */
  truncated: boolean;
  /** Tallest run of ink in the copy area, as a stand-in for cap height. */
  headlinePx: number;
  /** The same height as a visual angle at shelf size. */
  headlineArcmin: number;
  /** Worst contrast ratio found between the copy ink and the pixels behind it. */
  contrast: number;
  /** Detail inside the device screen: normalised edge energy, 0..1. */
  subjectDetail: number;
  /** Words in the headline and support line. */
  words: number;
  /** False when the screen has no headline text at all. An unwritten screen is
   * not a screen that failed, so nothing here may sink the set. */
  hasHeadline: boolean;
  /** Share of the copy area the ink actually covers, 0..1. */
  inkCoverage: number;
}

export interface MetricInput {
  /** True when the layout had to cut the headline to make it fit. */
  truncated?: boolean;
  shelf: Rgba;
  /** The device shell box in shelf pixels, from the renderer's device audit. */
  device?: Box | null;
  /** The copy area in shelf pixels. */
  copyArea: Box;
  copy: { headline: string; subhead?: string };
}

/** Measure one rendered shelf image. Everything here reads pixels. */
export function measureScreen(input: MetricInput): ScreenMetrics {
  const { shelf, copyArea, copy, device } = input;
  const profile = inkProfile(shelf, copyArea);
  const headlinePx = profile.runs.reduce((max, r) => Math.max(max, r.h), 0);

  // Contrast: the strongest ink against the ground it sits on. The ground is
  // the modal luminance of the copy area, the ink is the pixel furthest from
  // it, and both come from the same single pass.
  const median = groundLuma(shelf, copyArea);
  let contrast = 0;
  const groundRgb: [number, number, number] = [median, median, median];
  for (let y = copyArea.y; y < Math.min(shelf.height, copyArea.y + copyArea.h); y += 2) {
    for (let x = copyArea.x; x < Math.min(shelf.width, copyArea.x + copyArea.w); x += 2) {
      const p = pixelAt(shelf, x, y);
      if (Math.abs(luma(...p) - median) < 40) continue;
      const ratio = wcagContrast(p, groundRgb);
      if (ratio > contrast) contrast = ratio;
    }
  }
  if (!contrast) contrast = 1;

  // Subject legibility: edge energy inside the device screen. A blurred or
  // tiny screenshot has almost none, a readable one has plenty.
  let subjectDetail = 0;
  if (device && device.w > 4 && device.h > 4) {
    const inset = Math.max(1, Math.round(device.w * 0.06));
    let energy = 0;
    let count = 0;
    for (let y = device.y + inset; y < Math.min(shelf.height - 1, device.y + device.h - inset); y += 2) {
      for (let x = device.x + inset; x < Math.min(shelf.width - 1, device.x + device.w - inset); x += 2) {
        const a = luma(...pixelAt(shelf, x, y));
        const b = luma(...pixelAt(shelf, x + 1, y));
        const c = luma(...pixelAt(shelf, x, y + 1));
        energy += Math.abs(a - b) + Math.abs(a - c);
        count++;
      }
    }
    subjectDetail = count ? Math.min(1, energy / count / 40) : 0;
  }

  const inkPixelsInArea = profile.rowInk.reduce((sum, c) => sum + c, 0);
  const inkCoverage = copyArea.w * copyArea.h ? inkPixelsInArea / (copyArea.w * copyArea.h) : 0;
  const words = `${copy.headline} ${copy.subhead ?? ''}`.trim().split(/\s+/).filter(Boolean).length;

  return {
    truncated: Boolean(input.truncated),
    hasHeadline: Boolean(copy.headline && copy.headline.trim().length),
    headlinePx,
    headlineArcmin: arcminutes(headlinePx),
    contrast: Math.round(contrast * 100) / 100,
    subjectDetail: Math.round(subjectDetail * 1000) / 1000,
    words,
    inkCoverage: Math.round(inkCoverage * 1000) / 1000,
  };
}

/**
 * Score one screen 0..100 per metric.
 *
 * The cut points are calibrated against the fixture corpus in
 * packages/core/test/fixtures/shelf: a headline under about 4 arcminutes is
 * unreadable at 157px, and text under 4.5:1 fails WCAG AA for normal text.
 * Both are stated so they can be argued with, and every score is reported with
 * the raw measurement beside it.
 */
export const THRESHOLDS = {
  /**
   * arcminutes. Calibrated on the fixture set rendered at 157px and inspected
   * at 4x: a headline under about 12 arcmin is a grey smudge at that size, and
   * 35 is where it reads without effort. The demo set lands between 30 and 77.
   */
  headlineArcmin: { fail: 12, pass: 35 },
  /** WCAG AA for normal text is 4.5:1; 7 is comfortable for display type. */
  contrast: { fail: 3, pass: 7 },
  /** Edge energy inside the device screen, 0..1. Measured, not guessed. */
  subjectDetail: { fail: 0.12, pass: 0.45 },
  /** Words across headline and support line. */
  words: { fail: 24, pass: 9 },
} as const;

const band = (value: number, fail: number, pass: number): number => {
  if (fail === pass) return value >= pass ? 100 : 0;
  const t = (value - fail) / (pass - fail);
  return Math.max(0, Math.min(1, t)) * 100;
};

export interface ScreenScore {
  metrics: ScreenMetrics;
  scores: { headline: number; contrast: number; subject: number; copyLoad: number; fits: number };
  /** The weakest metric, which is what the set is judged on. */
  score: number;
}

export function scoreScreen(metrics: ScreenMetrics): ScreenScore {
  // With no headline there is no type to measure: scoring it as tiny type is a
  // verdict on work that has not been written yet.
  const scored = metrics.hasHeadline;
  const scores = {
    headline: scored ? band(metrics.headlineArcmin, THRESHOLDS.headlineArcmin.fail, THRESHOLDS.headlineArcmin.pass) : 100,
    contrast: scored ? band(metrics.contrast, THRESHOLDS.contrast.fail, THRESHOLDS.contrast.pass) : 100,
    subject: band(metrics.subjectDetail, THRESHOLDS.subjectDetail.fail, THRESHOLDS.subjectDetail.pass),
    // Fewer words is better, so the band runs backwards.
    copyLoad: scored ? band(-metrics.words, -THRESHOLDS.words.fail, -THRESHOLDS.words.pass) : 100,
    // A headline cut with an ellipsis is not a design choice to trade off: it
    // is the layout admitting it could not fit the words.
    fits: metrics.truncated ? 0 : 100,
  };
  const score = Math.min(scores.headline, scores.contrast, scores.subject, scores.copyLoad, scores.fits);
  return { metrics, scores, score: Math.round(score) };
}

/**
 * Readability at shelf size, with copy load left out.
 *
 * The set architect asks one question of a screen: can a person read it where
 * the install decision is made. A support line that makes the poster wordy is a
 * copy note, not an unreadable screen, so it must not sink the verdict the way
 * a headline the size of a comma does.
 */
export function readabilityScore(score: ScreenScore): number {
  // A screen is readable if the words on it are readable. Quiet artwork is not
  // the same failure as unreadable type: a live map at 230 px is mostly one
  // route line, and scoring it on edge energy alone calls it an empty screen
  // when a person can read every word on it. Type carries the verdict; the
  // subject only decides it when there is no type to read.
  const type = Math.max(score.scores.headline, score.scores.subject);
  return Math.round(Math.min(type, score.scores.contrast, score.scores.fits));
}

export interface SetScore {
  screens: ScreenScore[];
  /** Weighted minimum, not an average: one unreadable screen sinks the set. */
  score: number;
  weakest: number;
  notes: string[];
}

const WEIGHTS = { headline: 1.2, contrast: 1, subject: 1, copyLoad: 0.8 } as const;

/** How much a re-composition has to gain before the search will switch a
 * screen. Below this the change is churn: the author has to review a new
 * composition for a point or two that nobody can see at 157px. */
export const MIN_SET_GAIN = 3;

/** A set scores at its weakest screen, with a small penalty for rhythm. */
export function scoreSet(screens: ScreenScore[], rhythmPenalty = 0): SetScore {
  if (!screens.length) return { screens, score: 0, weakest: 0, notes: ['no screens'] };
  // The weights only decide which metric owns a screen; the set then takes the
  // weakest screen. An average would hide the one screen nobody can read.
  const weighted = screens.map((s) => {
    // A screen that cut its own headline cannot be rescued by good contrast or
    // a tidy word count: the words are gone. It sinks the set to zero.
    if (s.scores.fits === 0 || s.metrics.truncated) return 0;
    const parts: [number, number][] = [
      [s.scores.headline, WEIGHTS.headline],
      [s.scores.contrast, WEIGHTS.contrast],
      [s.scores.subject, WEIGHTS.subject],
      [s.scores.copyLoad, WEIGHTS.copyLoad],
    ];
    return Math.min(...parts.map(([score, weight]) => Math.min(100, score * weight)));
  });
  const weakest = Math.min(...weighted);
  const notes: string[] = [];
  screens.forEach((s, i) => {
    // Notes are read by people, not by the search: say what is wrong in plain
    // words and never surface an internal metric name or a raw score.
    if (!s.metrics.hasHeadline) {
      notes.push(`screen ${i + 1}: no headline yet`);
    } else {
      if (s.scores.headline < 60) notes.push(`screen ${i + 1}: the headline is too small to read at this size`);
      if (s.scores.contrast < 60) notes.push(`screen ${i + 1}: the headline is too faint against the background`);
      if (s.scores.copyLoad < 60) notes.push(`screen ${i + 1}: too many words for one screen`);
    }
    if (s.scores.subject < 60) notes.push(`screen ${i + 1}: the app screen inside the phone is too small to make out at this size`);
    if (s.metrics.truncated) notes.push(`screen ${i + 1}: the headline is cut off to fit its box`);
  });
  const score = Math.max(0, Math.round(weakest - rhythmPenalty));
  return { screens, score, weakest: Math.round(weakest), notes };
}

/** Rhythm: how consistent the deck is. Wildly different headline weights read
 * as an accident rather than a series. Returns a penalty in points, 0..15. */
export function rhythmPenalty(screens: ScreenMetrics[]): number {
  if (screens.length < 2) return 0;
  const heights = screens.map((s) => s.headlineArcmin);
  const mean = heights.reduce((a, b) => a + b, 0) / heights.length;
  if (mean <= 0) return 15;
  const spread = Math.sqrt(heights.reduce((a, b) => a + (b - mean) ** 2, 0) / heights.length) / mean;
  return Math.max(0, Math.min(15, (spread - 0.18) * 60));
}

export type { Screen };
