/**
 * The shelf test in the browser.
 *
 * Same core measurements as the MCP server: render the screen at the width a
 * store displays it, read the pixels back, score them. The browser is the only
 * place a human can see the same number the machine sees, so this module is
 * deliberately thin over core.
 */
import {
  beginCopyAudit,
  endCopyAudit,
  beginDeviceAudit,
  endDeviceAudit,
  measureScreen,
  paintScreen,
  resolveCopy,
  rhythmPenalty,
  scoreScreen,
  scoreSet,
  shelfTarget,
  type Box,
  type Project,
  type Screen,
  type ScreenMetrics,
  type ScreenScore,
  type SetScore,
  type StoreTarget,
} from '@shotforge/core';
import { getImage } from './host';

export interface ShelfRender {
  canvas: HTMLCanvasElement;
  pixels: { width: number; height: number; data: Uint8ClampedArray };
  device: Box | null;
  truncated: boolean;
  target: StoreTarget;
}

const imageCache = new Map<string, Promise<HTMLImageElement | undefined>>();

function cachedImage(screen: Screen): Promise<HTMLImageElement | undefined> {
  const src = screen.media?.src;
  if (!src) return Promise.resolve(undefined);
  const hit = imageCache.get(src);
  if (hit) return hit;
  const job = getImage(src) as Promise<HTMLImageElement | undefined>;
  imageCache.set(src, job);
  return job;
}

export async function shelfRender(
  project: Project,
  screen: Screen,
  target: StoreTarget,
  locale: string,
  width: number,
  index = 0,
): Promise<ShelfRender> {
  const shelf = shelfTarget(target, width);
  const image = await cachedImage(screen);
  const canvas = document.createElement('canvas');
  canvas.width = shelf.width;
  canvas.height = shelf.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('canvas 2d context unavailable');
  const boxes: Box[] = [];
  beginDeviceAudit((b) => boxes.push(b));
  let truncated = false;
  beginCopyAudit((r) => {
    if (r.lines.some((l) => l.endsWith('\u2026'))) truncated = true;
  });
  paintScreen(ctx as never, { project, screen, target: shelf, locale, image, index, total: project.screens.length });
  endCopyAudit();
  endDeviceAudit();
  const data = ctx.getImageData(0, 0, shelf.width, shelf.height);
  return { canvas, pixels: { width: shelf.width, height: shelf.height, data: data.data }, device: boxes[0] ?? null, truncated, target: shelf };
}

export async function measureAtShelf(
  project: Project,
  screen: Screen,
  target: StoreTarget,
  locale: string,
  width: number,
  index = 0,
): Promise<{ render: ShelfRender; metrics: ScreenMetrics; score: ScreenScore }> {
  const render = await shelfRender(project, screen, target, locale, width, index);
  const copy = resolveCopy(project, screen, locale);
  const metrics = measureScreen({
    truncated: render.truncated,
    shelf: render.pixels,
    device: render.device,
    copyArea: { x: 0, y: 0, w: render.pixels.width, h: Math.round(render.pixels.height * 0.34) },
    copy: { headline: copy.headline, subhead: copy.subhead },
  });
  return { render, metrics, score: scoreScreen(metrics) };
}

export interface ShelfAnalysis {
  screens: { index: number; render: ShelfRender; metrics: ScreenMetrics; score: ScreenScore }[];
  set: SetScore;
}

export async function analyzeShelf(project: Project, target: StoreTarget, locale: string, width: number): Promise<ShelfAnalysis> {
  const screens: ShelfAnalysis['screens'] = [];
  for (let i = 0; i < project.screens.length; i++) {
    const measured = await measureAtShelf(project, project.screens[i]!, target, locale, width, i);
    screens.push({ index: i, ...measured });
  }
  const set = scoreSet(
    screens.map((s) => s.score),
    rhythmPenalty(screens.map((s) => s.metrics)),
  );
  return { screens, set };
}

export interface ImproveOptions {
  budget?: number;
  onProgress?: (done: number, total: number) => void;
  themeIds: string[];
  layoutIds: string[];
}

export interface ImproveResult {
  project: Project;
  steps: { screen: number; before: number; after: number; tried: number }[];
  before: SetScore;
  after: SetScore;
}

/**
 * Coordinate ascent on the set score, in the browser.
 *
 * Same rule as the MCP tool: a candidate is judged by what it does to the whole
 * set with the other screens held still, because optimising one screen at a
 * time makes the deck incoherent.
 */
export async function improveShelf(
  project: Project,
  target: StoreTarget,
  locale: string,
  width: number,
  options: ImproveOptions,
): Promise<ImproveResult> {
  const initial = await analyzeShelf(project, target, locale, width);
  const current = initial.screens.map((s) => ({ metrics: s.metrics, scores: s.score.scores, score: s.score.score }));
  let working = project;
  const steps: ImproveResult['steps'] = [];
  const budget = options.budget ?? 160;
  const total = project.screens.length * budget;
  let done = 0;

  for (let index = 0; index < project.screens.length; index++) {
    const screen = working.screens[index]!;
    const baseCopy = resolveCopy(project, screen, locale);
    // The author's words stay as they are; the search only re-composes.
    const copies = [baseCopy.headline];
    const setScoreOf = (metrics: ScreenMetrics, scores: ScreenScore['scores']) => {
      const pool = current.map((s, i) => (i === index ? { metrics, scores, score: 0 } : s));
      return scoreSet(pool, rhythmPenalty(pool.map((s) => s.metrics))).score;
    };
    let bestScore = setScoreOf(current[index]!.metrics, current[index]!.scores);
    let best: { themeId: string; layout: string; headline: string; metrics: ScreenMetrics; scores: ScreenScore['scores'] } | null = null;
    let tried = 0;

    outer: for (const themeId of options.themeIds) {
      for (const layout of options.layoutIds) {
        for (const headline of copies) {
          if (tried >= budget) break outer;
          const candidate: Screen = {
            ...screen,
            themeId,
            layout: layout as Screen['layout'],
            copy: { ...screen.copy, [locale]: { ...(screen.copy[locale] ?? { headline }), headline } },
          };
          const probe: Project = { ...working, screens: working.screens.map((s, i) => (i === index ? candidate : s)) };
          const { metrics, score } = await measureAtShelf(probe, candidate, target, locale, width, index);
          tried++;
          done++;
          if (done % 8 === 0) options.onProgress?.(done, total);
          const setScore = setScoreOf(metrics, score.scores);
          if (setScore > bestScore) {
            bestScore = setScore;
            best = { themeId, layout, headline, metrics, scores: score.scores };
          }
        }
      }
    }

    if (best) {
      working = {
        ...working,
        screens: working.screens.map((s, i) =>
          i === index
            ? { ...s, themeId: best!.themeId, layout: best!.layout as Screen['layout'], copy: { ...s.copy, [locale]: { ...(s.copy[locale] ?? { headline: best!.headline }), headline: best!.headline } } }
            : s,
        ),
      };
      current[index] = { metrics: best.metrics, scores: best.scores, score: scoreScreen(best.metrics).score };
    }
    steps.push({ screen: index + 1, before: initial.screens[index]!.score.score, after: current[index]!.score, tried });
  }

  const after = await analyzeShelf(working, target, locale, width);
  options.onProgress?.(total, total);
  return { project: working, steps, before: initial.set, after: after.set };
}
