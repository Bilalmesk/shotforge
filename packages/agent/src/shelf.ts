/**
 * Shelf-side rendering and search, in Node.
 *
 * Core owns the measurements and the scoring; this module owns the canvas, so
 * a shelf render can be produced, read back pixel by pixel, and searched over
 * without any browser.
 */
import { createCanvas } from '@napi-rs/canvas';
import {
  LAYOUTS,
  beginCopyAudit,
  endCopyAudit,
  THEMES,
  beginDeviceAudit,
  endDeviceAudit,
  measureScreen,
  paintScreen,
  resolveCopy,
  rhythmPenalty,
  scoreScreen,
  MIN_SET_GAIN,
  scoreSet,
  shelfTarget,
  type Box,
  type LayoutId,
  type Project,
  type Rgba,
  type Screen,
  type ScreenMetrics,
  type ScreenScore,
  type SetScore,
  type StoreTarget,
} from '@shotforge/core';
import { imageForScreen, registerFonts } from './host.js';

export interface ShelfRender {
  canvas: any;
  pixels: Rgba;
  device: Box | null;
  truncated: boolean;
  target: StoreTarget;
}

/** Render one screen at the width a store actually displays it. */
export async function shelfRender(
  project: Project,
  screen: Screen,
  target: StoreTarget,
  locale: string,
  width: number,
  index = 0,
): Promise<ShelfRender> {
  registerFonts();
  const shelf = shelfTarget(target, width);
  const image = await imageForScreen(screen);
  const canvas = createCanvas(shelf.width, shelf.height);
  const ctx = canvas.getContext('2d');
  const boxes: Box[] = [];
  beginDeviceAudit((b) => boxes.push(b));
  let truncated = false;
  beginCopyAudit((r) => {
    if (process.env.SF_DEBUG_COPY) console.error('COPY', JSON.stringify({ size: Math.round(r.headlineSize), lines: r.lines }));
    if (r.lines.some((l) => l.endsWith('\u2026'))) truncated = true;
  });
  paintScreen(ctx as never, { project, screen, target: shelf, locale, image, index, total: project.screens.length });
  endCopyAudit();
  endDeviceAudit();
  const data = ctx.getImageData(0, 0, shelf.width, shelf.height);
  return {
    canvas,
    pixels: { width: shelf.width, height: shelf.height, data: data.data },
    device: boxes[0] ?? null,
    truncated,
    target: shelf,
  };
}

/** The copy area used for measurement: the top third, where copy lives. */
function copyAreaFor(render: ShelfRender): Box {
  return { x: 0, y: 0, w: render.pixels.width, h: Math.round(render.pixels.height * 0.34) };
}

export async function measureScreenAtShelf(
  project: Project,
  screen: Screen,
  target: StoreTarget,
  locale: string,
  width: number,
  index = 0,
): Promise<{ metrics: ScreenMetrics; render: ShelfRender; score: ScreenScore }> {
  const render = await shelfRender(project, screen, target, locale, width, index);
  const copy = resolveCopy(project, screen, locale);
  const metrics = measureScreen({
    truncated: render.truncated,
    shelf: render.pixels,
    device: render.device,
    copyArea: copyAreaFor(render),
    copy: { headline: copy.headline, subhead: copy.subhead },
  });
  return { metrics, render, score: scoreScreen(metrics) };
}

export async function analyzeProject(
  project: Project,
  target: StoreTarget,
  locale: string,
  width: number,
): Promise<{ screens: { index: number; theme: string; layout: string; metrics: ScreenMetrics; score: number; scores: ScreenScore['scores'] }[]; set: SetScore }> {
  const out: { index: number; theme: string; layout: string; metrics: ScreenMetrics; score: number; scores: ScreenScore['scores'] }[] = [];
  for (let i = 0; i < project.screens.length; i++) {
    const screen = project.screens[i]!;
    const { metrics, score } = await measureScreenAtShelf(project, screen, target, locale, width, i);
    out.push({
      index: i + 1,
      theme: screen.themeId ?? project.themeId,
      layout: screen.layout ?? 'theme default',
      metrics,
      score: score.score,
      scores: score.scores,
    });
  }
  const set = scoreSet(
    out.map((s) => ({ metrics: s.metrics, scores: s.scores, score: s.score })),
    rhythmPenalty(out.map((s) => s.metrics)),
  );
  return { screens: out, set };
}

/** Shorten a headline without cutting a word in half. */
function shorten(text: string, ratio: number): string {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length <= 2) return text;
  const keep = Math.max(2, Math.round(words.length * ratio));
  return words.slice(0, keep).join(' ');
}

export interface Candidate {
  themeId: string;
  layout: LayoutId;
  headline: string;
  subhead?: string;
}

export interface Improvement {
  screen: number;
  before: number;
  after: number;
  best: Candidate;
  metrics: ScreenMetrics;
  tried: number;
}

/**
 * Search one screen across themes, layouts and copy lengths, and keep the
 * candidate that reads best at shelf size. Bounded on purpose: the caller says
 * how many candidates to try and gets the count back.
 */
export async function improveScreen(
  project: Project,
  index: number,
  target: StoreTarget,
  locale: string,
  width: number,
  budget = 480,
): Promise<Improvement> {
  const screen = project.screens[index]!;
  const baseCopy = resolveCopy(project, screen, locale);
  const before = await measureScreenAtShelf(project, screen, target, locale, width, index);

  const layoutIds = Object.keys(LAYOUTS) as LayoutId[];
  const copyVariants = [1, 0.6, 0.4].map((ratio) => ({
    headline: shorten(baseCopy.headline, ratio),
    subhead: baseCopy.subhead,
  }));
  const themes = THEMES.map((t) => t.id);

  let best: { score: number; candidate: Candidate; metrics: ScreenMetrics } | null = null;
  let tried = 0;
  outer: for (const themeId of themes) {
    for (const layout of layoutIds) {
      for (const copy of copyVariants) {
        if (tried >= budget) break outer;
        const candidateScreen: Screen = {
          ...screen,
          themeId,
          layout,
          copy: { ...screen.copy, [locale]: { ...(screen.copy[locale] ?? { headline: copy.headline }), headline: copy.headline, subhead: copy.subhead } },
        };
        const probe: Project = { ...project, screens: [candidateScreen] };
        const { metrics, score } = await measureScreenAtShelf(probe, candidateScreen, target, locale, width, 0);
        tried++;
        if (!best || score.score > best.score) best = { score: score.score, candidate: { themeId, layout, headline: copy.headline, subhead: copy.subhead }, metrics };
      }
    }
  }

  return {
    screen: index + 1,
    before: before.score.score,
    after: best?.score ?? before.score.score,
    best: best?.candidate ?? { themeId: screen.themeId ?? project.themeId, layout: (screen.layout ?? 'hero-top') as LayoutId, headline: baseCopy.headline },
    metrics: best?.metrics ?? before.metrics,
    tried,
  };
}

/**
 * Coordinate ascent on the SET score.
 *
 * Optimising each screen alone makes the deck incoherent: two screens jump to
 * 100, the rest stay where they were, and the rhythm penalty eats the gain. So
 * each candidate is judged by what it does to the whole set, with the other
 * screens held still.
 */
export async function improveSet(
  project: Project,
  target: StoreTarget,
  locale: string,
  width: number,
  budget = 240,
  only?: number[],
): Promise<{ project: Project; steps: { screen: number; before: number; after: number; best: Candidate; tried: number }[]; before: SetScore; after: SetScore }> {
  const analysis = await analyzeProject(project, target, locale, width);
  const before = analysis.set;
  const current = analysis.screens.map((s) => ({ metrics: s.metrics, scores: s.scores, score: s.score }));
  let working = project;
  const steps: { screen: number; before: number; after: number; best: Candidate; tried: number }[] = [];

  const indices = only ?? project.screens.map((_, i) => i);
  for (const index of indices) {
    const screen = working.screens[index]!;
    const baseCopy = resolveCopy(project, screen, locale);
    // split-diagonal's angled field reads as a clipping bug at shelf size, so
    // the search does not offer it. It stays available to authors by hand.
    const layoutIds = (Object.keys(LAYOUTS) as LayoutId[]).filter((id) => id !== 'split-diagonal');
    // The copy is the author's. The search re-composes; it does not rewrite
    // their words. A headline that is too long shows up as a copy-load note
    // instead, so the fix is a decision they make.
    const copyVariants = [{ headline: baseCopy.headline, subhead: baseCopy.subhead }];
    const setScoreOf = (metrics: ScreenMetrics, scores: ScreenScore['scores']) => {
      const pool = current.map((s, i) => (i === index ? { metrics, scores, score: 0 } : s));
      return scoreSet(pool, rhythmPenalty(pool.map((s) => s.metrics))).score;
    };

    let bestScore = setScoreOf(current[index]!.metrics, current[index]!.scores);
    let best: { candidate: Candidate; metrics: ScreenMetrics; scores: ScreenScore['scores'] } | null = null;
    let tried = 0;
    outer: for (const themeId of THEMES.map((t) => t.id)) {
      for (const layout of layoutIds) {
        for (const copy of copyVariants) {
          if (tried >= budget) break outer;
          const candidateScreen: Screen = {
            ...screen,
            themeId,
            layout,
            copy: {
              ...screen.copy,
              [locale]: { ...(screen.copy[locale] ?? { headline: copy.headline }), headline: copy.headline, subhead: copy.subhead },
            },
          };
          const probe: Project = { ...working, screens: working.screens.map((s, i) => (i === index ? candidateScreen : s)) };
          const { metrics, score } = await measureScreenAtShelf(probe, candidateScreen, target, locale, width, index);
          tried++;
          const setScore = setScoreOf(metrics, score.scores);
          if (setScore >= bestScore + MIN_SET_GAIN) {
            bestScore = setScore;
            best = { candidate: { themeId, layout, headline: copy.headline, subhead: copy.subhead }, metrics, scores: score.scores };
          }
        }
      }
    }

    if (best) {
      working = applyImprovement(working, index, locale, best.candidate);
      current[index] = { metrics: best.metrics, scores: best.scores, score: scoreScreen(best.metrics).score };
    }
    steps.push({ screen: index + 1, before: before.screens[index]?.score ?? 0, after: current[index]!.score, best: best?.candidate ?? { themeId: screen.themeId ?? project.themeId, layout: (screen.layout ?? 'hero-top') as LayoutId, headline: baseCopy.headline }, tried });
  }

  const after = await analyzeProject(working, target, locale, width);
  return { project: working, steps, before, after: after.set };
}

/** Apply an improvement to the project (pure: returns a new project). */
export function applyImprovement(project: Project, index: number, locale: string, candidate: Candidate): Project {
  const screens = project.screens.map((s, i) => {
    if (i !== index) return s;
    const existing = s.copy[locale] ?? { headline: candidate.headline };
    return {
      ...s,
      themeId: candidate.themeId,
      layout: candidate.layout,
      copy: { ...s.copy, [locale]: { ...existing, headline: candidate.headline, subhead: candidate.subhead ?? existing.subhead } },
    };
  });
  return { ...project, screens };
}
