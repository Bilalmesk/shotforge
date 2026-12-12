import { useEffect, useMemo, useRef, useState } from 'react';
import {
  SHELF_WIDTHS,
  architectSet,
  readabilityScore,
  type ArchitectReport,
  type ClaimStrength,
} from '@shotforge/core';
import type { Editor } from '../store';
import { measureAtShelf, type ShelfRender } from '../shelf';

/**
 * The Set Architect screen.
 *
 * The verdict is the product, so it comes before the pictures: one sentence
 * saying what the deck is and what the screens cannot do, in words the author
 * can argue with. The order, the job of each slot and the number behind it come
 * next, and the screens that were left out come last with their reasons.
 */

interface ClaimRow {
  caption: string;
  strength: ClaimStrength;
}

const STRENGTHS: { id: ClaimStrength; label: string; hint: string }[] = [
  { id: 'strong', label: 'Strong', hint: 'the screen proves it' },
  { id: 'supported', label: 'Supported', hint: 'the app does it, the screen shows it in passing' },
  { id: 'weak', label: 'Weak', hint: 'true, but the screen barely shows it' },
  { id: 'none', label: 'No claim', hint: 'nothing you would defend on this screen' },
];

/** One slot of the deck, with its poster at shelf size beside the reasoning. */
function SlotPoster({ render }: { render: ShelfRender | undefined }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !render) return;
    canvas.width = render.canvas.width;
    canvas.height = render.canvas.height;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.drawImage(render.canvas, 0, 0);
  }, [render]);
  return <canvas ref={ref} className="deck-poster" aria-label="poster at shelf size" />;
}

export default function ArchitectView({ editor }: { editor: Editor }) {
  const { project, target, locale } = editor;
  const [claims, setClaims] = useState<ClaimRow[]>(() =>
    project.screens.map((s) => ({
      caption: s.claim?.text ?? s.copy?.[locale]?.headline ?? s.copy?.[project.defaultLocale]?.headline ?? '',
      strength: s.claim?.strength ?? 'supported',
    })),
  );
  const [report, setReport] = useState<ArchitectReport | null>(null);
  const [renders, setRenders] = useState<ShelfRender[]>([]);
  const [busy, setBusy] = useState(false);

  // The set can be replaced under this screen (Load demo, Open project). The
  // caption rows belong to the screens, so they are rebuilt whenever the set
  // changes rather than carried over from the previous project.
  const setKey = project.screens.map((s) => s.id ?? '').join('|');
  useEffect(() => {
    setClaims(
      project.screens.map((s) => ({
        caption: s.claim?.text ?? s.copy?.[locale]?.headline ?? s.copy?.[project.defaultLocale]?.headline ?? '',
        strength: s.claim?.strength ?? 'supported',
      })),
    );
    setReport(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setKey, locale]);

  const resolvedTarget = target;
  const autoBuild = useMemo(() => new URLSearchParams(window.location.search).get('build') === '1', []);
  // A linked demo loads its screens asynchronously. Measuring before they land
  // scores an empty set, so the automatic run waits for the screenshots.
  const ready = project.screens.length > 0 && project.screens.every((s) => Boolean(s.media?.src));
  useEffect(() => {
    if (autoBuild && ready) void build();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoBuild, ready, setKey]);

  async function build() {
    setBusy(true);
    try {
      const measured = [];
      const shots: ShelfRender[] = [];
      for (let i = 0; i < project.screens.length; i++) {
        const m = await measureAtShelf(project, project.screens[i]!, resolvedTarget, locale, SHELF_WIDTHS.appleWide, i);
        shots.push(m.render);
        const claim = claims[i];
        measured.push({
          index: i + 1,
          label: (claim?.caption || `screen ${i + 1}`).slice(0, 60),
          shelfScore: readabilityScore(m.score),
          inkCoverage: m.metrics.inkCoverage,
          largestTextArcmin: m.metrics.headlineArcmin,
          textContrast: m.metrics.contrast,
          truncated: m.metrics.truncated,
          claim: claim && claim.caption.trim() ? { text: claim.caption.trim(), strength: claim.strength } : undefined,
        });
      }
      setRenders(shots);
      setReport(architectSet(measured));
    } finally {
      setBusy(false);
    }
  }

  function applyOrder() {
    if (!report || report.verdict !== 'funnel') return;
    // Move screens into deck order one at a time, from the top, so the indices
    // the architect used still point at the screens it measured.
    const order = report.deck.map((s) => s.screenIndex - 1);
    order.forEach((from, to) => editor.actions.moveScreen(from, to));
  }

  const verdict = useMemo(() => {
    if (!report) return null;
    if (report.verdict === 'weak-set') {
      return `This set cannot carry a funnel yet. ${report.missing.join('. ')}.`;
    }
    const first = report.deck[0];
    const second = report.deck[1];
    const tail = second ? `, then ${second.label.toLowerCase()} as proof` : '';
    return `The deck works: ${first?.label} carries the hook${tail}. ${report.dropped.length ? `${report.dropped.length} screen(s) left out, each with its reason below.` : 'Every screen earned a slot.'}`;
  }, [report]);

  return (
    <div className="architect">
      <header className="architect-head">
        <h2>Set Architect</h2>
        <p className="architect-lede">
          A store listing is a funnel, not a folder: the shelf shows the first two screenshots at about 230 px and the install decision is made there. Write
          the claim each screen makes, say how strongly you would defend it, and this decides the order from what the shelf measurement can read.
        </p>
      </header>

      {verdict ? (
        <section className={report?.verdict === 'funnel' ? 'verdict ok' : 'verdict warn'} role="status">
          <strong>{report?.verdict === 'funnel' ? 'Funnel' : 'Not a funnel yet'}</strong>
          <p>{verdict}</p>
        </section>
      ) : null}

      {report?.verdict === 'funnel' ? (
        <section className="deck">
          {report.deck.map((slot) => (
            <article key={slot.position} className={`deck-slot job-${slot.job}`}>
              <div className="deck-slot-head">
                <span className="deck-num">{slot.position}</span>
                <span className="deck-job">{slot.job}</span>
                <SlotPoster render={renders[slot.screenIndex - 1]} />
              </div>
              <div className="deck-slot-body">
                <p className="deck-caption">{slot.label}</p>
                <p className="deck-brief">{slot.brief}</p>
                <ul className="deck-evidence">
                  {slot.evidence.map((e) => (
                    <li key={e}>{e}</li>
                  ))}
                </ul>
              </div>
            </article>
          ))}
          <button className="ghost" onClick={applyOrder}>
            Apply this order to the project
          </button>
        </section>
      ) : null}

      {report && report.dropped.length ? (
        <section className="dropped">
          <h3>Left out</h3>
          <ul>
            {report.dropped.map((d) => (
              <li key={d.screenIndex}>
                <strong>{d.label}</strong> - {d.reason}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="claims">
        <h3>Claims</h3>
        {project.screens.map((s, i) => (
          <div className="claim-row" key={s.id ?? i}>
            <span className="claim-index">{i + 1}</span>
            <input
              type="text"
              value={claims[i]?.caption ?? ''}
              placeholder="What this screen does for the user, in your words"
              onChange={(e) => {
                const next = [...claims];
                next[i] = { ...(next[i] ?? { strength: 'supported' }), caption: e.target.value };
                setClaims(next);
              }}
            />
            <select
              value={claims[i]?.strength ?? 'supported'}
              onChange={(e) => {
                const next = [...claims];
                next[i] = { ...(next[i] ?? { caption: '' }), strength: e.target.value as ClaimStrength };
                setClaims(next);
              }}
            >
              {STRENGTHS.map((s2) => (
                <option key={s2.id} value={s2.id} title={s2.hint}>
                  {s2.label}
                </option>
              ))}
            </select>
            <button
              className="ghost"
              onClick={() => editor.actions.setCopy(i, locale, { ...(editor.project.screens[i]?.copy?.[locale] ?? {}), headline: claims[i]?.caption ?? '' })}
              title="Use this caption as the screen's headline"
            >
              Use as headline
            </button>
          </div>
        ))}
        <button data-primary onClick={() => void build()} disabled={busy}>
          {busy ? 'Measuring at 230 px...' : 'Build the deck'}
        </button>
      </section>
    </div>
  );
}
