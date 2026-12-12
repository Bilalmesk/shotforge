import { useEffect, useRef, useState } from 'react';
import { LAYOUTS, THEMES, TARGETS_BY_ID, SHELF_WIDTHS, type Project, type StoreTarget } from '@shotforge/core';
import type { Editor } from '../store';
import { analyzeShelf, improveShelf, shelfRender, type ShelfAnalysis } from '../shelf';

/**
 * The score as something a person can act on: which screen is holding the set
 * back and what to do about it. No weighting, no formula.
 */
function weakestSentence(analysis: ShelfAnalysis, hasImage: (index: number) => boolean): string {
  const num = (s: any) => (typeof s.score === 'number' ? s.score : (s.score?.score ?? 0));
  const list = [...analysis.screens].sort((a: any, b: any) => num(a) - num(b));
  const weakest: any = list[0];
  if (!weakest) return 'Add a screen to score the set.';
  // Screen numbers are 1-based in the notes and in everything a person reads.
  const zero = Number(weakest.index ?? weakest.screen ?? 0);
  const shown = zero + 1;
  if (!hasImage(zero)) {
    return `Screen ${shown} has no screenshot yet. Drop one on it in Design, then this measures how it reads at shelf size.`;
  }
  const score = Math.round(num(weakest));
  const note = analysis.set.notes.find((n) => n.startsWith(`screen ${shown}: `)) ?? '';
  const why = note.replace(/^screen \d+: /, '').replace(/\.$/, '');
  if (why === 'no headline yet') {
    return `Screen ${shown} has no headline yet. Write one in Copy and this measures how it reads at shelf size.`;
  }
  if (score >= 70) return `All ${analysis.screens.length} screens read at shelf size. The weakest is screen ${shown}, and nothing here needs fixing.`;
  const reason = why ? `: ${why}` : '';
  return `Screen ${shown} is holding the set back at ${score}${reason}. Improving the set re-composes it and keeps your words.`;
}

/** The per-screen line under a poster: the reason it scored that way, in words. */
function screenVerdict(notes: string[], index: number): string {
  const note = notes.find((n) => n.startsWith(`screen ${index + 1}: `));
  if (note) return note.replace(/^screen \d+: /, '');
  return 'reads at this size';
}

function ShelfCanvas({ editor, index, width, zoom }: { editor: Editor; index: number; width: number; zoom: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let cancelled = false;
    const target = TARGETS_BY_ID[editor.targetId] ?? TARGETS_BY_ID['appstore-iphone-6.9']!;
    void (async () => {
      // Two renders from the same scene: the small one is for scoring, this one
      // is for the eye. Rendering at the display size times the pixel ratio is
      // what stops the preview being an upscaled thumbnail.
      const dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
      const render = await shelfRender(editor.project, editor.project.screens[index]!, target, editor.locale, Math.round(width * zoom * dpr), index);
      if (cancelled || !ref.current) return;
      const canvas = ref.current;
      canvas.width = render.canvas.width;
      canvas.height = render.canvas.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(render.canvas, 0, 0);
    })();
    return () => {
      cancelled = true;
    };
  }, [editor.project, editor.targetId, editor.locale, index, width, zoom]);
  return <canvas ref={ref} className="shelf-canvas" style={{ width: width * zoom, height: 'auto' }} />;
}

function scoreTone(score: number): string {
  if (score >= 80) return 'good';
  if (score >= 55) return 'ok';
  return 'bad';
}

export default function ShelfView({ editor, onAnalysis }: { editor: Editor; onAnalysis: (a: ShelfAnalysis | null) => void }) {
  const [width, setWidth] = useState<number>(SHELF_WIDTHS.appleNarrow);
  const [analysis, setAnalysis] = useState<ShelfAnalysis | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [report, setReport] = useState<string[]>([]);

  const target = (TARGETS_BY_ID[editor.targetId] ?? TARGETS_BY_ID['appstore-iphone-6.9']!) as StoreTarget;

  const run = async () => {
    setBusy('Measuring');
    try {
      const result = await analyzeShelf(editor.project, target, editor.locale, width);
      setAnalysis(result);
      onAnalysis(result);
    } finally {
      setBusy(null);
    }
  };

  useEffect(() => {
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor.project, editor.targetId, editor.locale, width]);

  const improve = async () => {
    setBusy('Searching');
    setProgress(0);
    const lines: string[] = [];
    try {
      const result = await improveShelf(editor.project, target, editor.locale, width, {
        budget: 160,
        themeIds: THEMES.map((t) => t.id),
        layoutIds: Object.keys(LAYOUTS),
        onProgress: (done, total) => setProgress(Math.round((done / total) * 100)),
      });
      for (const step of result.steps) {
        if (step.after > step.before) lines.push(`Screen ${step.screen}: re-composed and your words kept, ${step.before} to ${step.after}.`);
      }
      lines.push(`The set went from ${result.before.score} to ${result.after.score}.`);
      editor.actions.replace(result.project as Project);
    } finally {
      setBusy(null);
      setReport(lines);
    }
  };

  return (
    <section className="shelf-view">
      <div className="shelf-head">
        <div>
          <h2>Your screenshots, at the size the store really shows them</h2>
          <p className="hint">
            At {width}px wide each poster is {Math.round((width / target.width) * 1000) / 10}% of its export width. This is what a person
            browsing the store actually sees, and what decides whether they read it.
          </p>
        </div>
        <div className="shelf-controls">
          <label>
            Display width
            <select value={width} onChange={(e) => setWidth(Number(e.target.value))}>
              <option value={SHELF_WIDTHS.appleNarrow}>{SHELF_WIDTHS.appleNarrow}px - Apple, 1000-1319px window</option>
              <option value={SHELF_WIDTHS.appleWide}>{SHELF_WIDTHS.appleWide}px - Apple, 1320px and up</option>
              <option value={SHELF_WIDTHS.appleMobile}>{SHELF_WIDTHS.appleMobile}px - Apple, narrow viewport</option>
            </select>
          </label>
          <button className="ghost" onClick={() => void run()} disabled={Boolean(busy)}>
            Re-measure
          </button>
          <button onClick={() => void improve()} disabled={Boolean(busy)}>
            {busy === 'Searching' ? `Searching ${progress}%` : 'Improve set'}
          </button>
        </div>
      </div>

      {editor.project.screens.every((s) => !s.media?.src) && (
        <div className="empty-state">
          <strong>No screenshots in this set yet.</strong>
          <p>
            Drop a screenshot in Design, or start from files in Upload. This view measures how your screens read at the size the
            store shows them, so there is nothing to measure until one is in.
          </p>
        </div>
      )}

      {analysis && (
        <div className="set-score">
          <span className={`score-badge big ${scoreTone(analysis.set.score)}`}>{analysis.set.score}</span>
          <div>
            <strong>Set score</strong>
            <p className="hint">{weakestSentence(analysis, (i) => Boolean(editor.project.screens[i]?.media?.src))}</p>
          </div>
        </div>
      )}

      <div className="shelf-row">
        {(analysis?.screens ?? []).map((screen) => (
          <figure key={screen.index} className="shelf-card">
            <ShelfCanvas editor={editor} index={screen.index} width={width} zoom={2} />
            <figcaption>
              <span className={`score-badge ${scoreTone(screen.score.score)}`}>{screen.score.score}</span>
              <span className="shelf-metrics">
                {editor.project.screens[screen.index]?.media?.src
                  ? screenVerdict(analysis?.set.notes ?? [], screen.index)
                  : 'no screenshot yet'}
              </span>
            </figcaption>
          </figure>
        ))}
      </div>

      {analysis?.set.notes.length ? (
        <ul className="shelf-notes">
          {analysis.set.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      ) : analysis ? (
        <p className="hint">Every screen passes. Nothing to fix.</p>
      ) : null}

      {report.length ? (
        <ul className="shelf-notes">
          {report.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

export function ScoreRail({ analysis }: { analysis: ShelfAnalysis | null }) {
  if (!analysis) return null;
  return (
    <div className="score-rail" title="Shelf score per screen, at the display width">
      <span className={`score-badge ${scoreTone(analysis.set.score)}`}>{analysis.set.score}</span>
      {analysis.screens.map((s) => (
        <span key={s.index} className={`rail-chip ${scoreTone(s.score.score)}`} title={`screen ${s.index + 1}: ${s.score.score}`}>
          {s.score.score}
        </span>
      ))}
    </div>
  );
}

export function ListingView({ editor }: { editor: Editor }) {
  const [width, setWidth] = useState<number>(SHELF_WIDTHS.appleNarrow);
  return (
    <section className="listing-view">
      <div className="listing-head">
        <div>
          <h2>Listing</h2>
          <p className="hint">How the set sits on a product page at {width}px per screenshot.</p>
        </div>
        <label>
          Display width
          <select value={width} onChange={(e) => setWidth(Number(e.target.value))}>
            <option value={SHELF_WIDTHS.appleNarrow}>{SHELF_WIDTHS.appleNarrow}px</option>
            <option value={SHELF_WIDTHS.appleWide}>{SHELF_WIDTHS.appleWide}px</option>
            <option value={SHELF_WIDTHS.appleMobile}>{SHELF_WIDTHS.appleMobile}px</option>
          </select>
        </label>
      </div>
      {editor.project.screens.every((s) => !s.media?.src) && (
        <div className="empty-state">
          <strong>Nothing to lay out yet.</strong>
          <p>Add a screenshot in Design or Upload, and this shows how the set sits on a product page.</p>
        </div>
      )}
      <div className="listing-page">
        <div className="listing-app">
          <div className="listing-icon">{editor.project.app.name.slice(0, 1).toUpperCase()}</div>
          <div>
            <strong>{editor.project.app.name}</strong>
            <p className="hint">{editor.project.app.tagline ?? 'Your tagline'}</p>
          </div>
        </div>
        <div className="listing-strip">
          {editor.project.screens.map((_, i) => (
            <ShelfCanvas key={i} editor={editor} index={i} width={width} zoom={1} />
          ))}
        </div>
      </div>
    </section>
  );
}
