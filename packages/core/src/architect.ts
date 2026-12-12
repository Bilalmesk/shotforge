/**
 * Set Architect.
 *
 * A store listing is not a folder of pictures, it is a funnel: a shelf shows the
 * first two or three screenshots at about 230 px wide, and the install decision
 * is mostly made there. This module decides the order of a set from evidence
 * rather than taste, and says plainly when the screens cannot carry a funnel.
 *
 * The evidence comes from the shelf measurement in shelf.ts, which renders each
 * screen at the width a store actually paints it and reads the pixels. Nothing
 * here invents a score: every placement reports the numbers that decided it.
 */
import type { ClaimStrength } from './types.js';

/** How much a claim the author can defend is worth in the hook slot. */
export const CLAIM_WEIGHT: Record<ClaimStrength, number> = {
  strong: 100,
  supported: 70,
  weak: 35,
  none: 0,
};

/** A screen is readable at shelf size at or above this shelf score. Below it,
 * the copy cannot be read where the decision is made, so the screen is not a
 * candidate for a slot no matter how good its claim is. */
export const READABLE_AT_SHELF = 55;

export type SlotJob = 'hook' | 'proof' | 'feature' | 'close';

export interface ArchitectScreen {
  /** 1-based position in the set as imported, so a report can name it. */
  index: number;
  label: string;
  /** Score from scoreScreen() on the shelf-sized render, 0..100. */
  shelfScore: number;
  /** Share of the copy area the ink covers, a rough density signal. */
  inkCoverage?: number;
  truncated: boolean;
  /** The claim the author can defend on this screen, if any. */
  claim?: { text: string; strength: ClaimStrength };
}

export interface DeckSlot {
  position: number;
  job: SlotJob;
  screenIndex: number;
  label: string;
  /** What the copy in this slot has to do, in one sentence. */
  brief: string;
  /** The numbers that put this screen here. */
  evidence: string[];
}

export interface DroppedScreen {
  screenIndex: number;
  label: string;
  reason: string;
}

export interface ArchitectReport {
  verdict: 'funnel' | 'weak-set';
  deck: DeckSlot[];
  dropped: DroppedScreen[];
  /** What the set is missing, when the screens cannot carry a funnel. */
  missing: string[];
  notes: string[];
}

const JOB_BRIEF: Record<SlotJob, string> = {
  hook: 'Say the one thing this app does that the person came for, in the fewest words that still make sense at 230 px.',
  proof: 'Back the hook with something the screen itself shows: a number, a result, a state the app reached.',
  feature: 'Name the feature the screen shows and stop. One idea per screen.',
  close: 'Close the set: the app name, or the one line that makes installing the obvious next step.',
};

function strengthOf(screen: ArchitectScreen): number {
  return CLAIM_WEIGHT[screen.claim?.strength ?? 'none'];
}

/** The evidence line for a slot, in words a person can check against the render. */
function evidenceFor(screen: ArchitectScreen, extra?: string): string[] {
  const out = [`reads at shelf size: ${screen.shelfScore}/100`];
  if (screen.claim) out.push(`claim: "${screen.claim.text}" (${screen.claim.strength})`);
  else out.push('no claim supplied');
  if (extra) out.push(extra);
  return out;
}

/**
 * Order a set into a deck, or say why it cannot be one.
 *
 * The order is decided in this sequence: the hook is the screen with the best
 * combination of shelf legibility and a defensible claim; proof is the strongest
 * remaining claim; the rest are features, most readable first; and if there are
 * five or more screens the last slot closes the set.
 */
export function architectSet(screens: ArchitectScreen[]): ArchitectReport {
  const notes: string[] = [];
  const dropped: DroppedScreen[] = [];
  const missing: string[] = [];

  const usable: ArchitectScreen[] = [];
  for (const s of screens) {
    if (s.truncated) {
      dropped.push({ screenIndex: s.index, label: s.label, reason: 'the headline is cut off to fit its box, so the words are already lost' });
      continue;
    }
    if (s.shelfScore < READABLE_AT_SHELF) {
      dropped.push({
        screenIndex: s.index,
        label: s.label,
        reason: `not readable at shelf size (${s.shelfScore}/100, below ${READABLE_AT_SHELF})`,
      });
      continue;
    }
    if (!s.claim || s.claim.strength === 'none') {
      dropped.push({ screenIndex: s.index, label: s.label, reason: 'no claim the author can defend on this screen' });
      continue;
    }
    usable.push(s);
  }

  if (usable.length < 2) missing.push(`only ${usable.length} screen(s) are both readable at shelf size and carry a claim; a funnel needs at least two`);
  if (!usable.some((s) => s.claim?.strength === 'strong')) {
    missing.push('no screen carries a strong claim; the strongest is only "supported" or weaker');
  }
  const unreadable = screens.filter((s) => !s.truncated && s.shelfScore < READABLE_AT_SHELF).length;
  if (unreadable > 0) missing.push(`${unreadable} of ${screens.length} screens are not readable at 230 px`);

  if (usable.length < 2 || missing.length >= 2) {
    return {
      verdict: 'weak-set',
      deck: [],
      dropped,
      missing,
      notes: [
        'The screens cannot carry a funnel as they are, so no order is proposed. Fix the named gaps and run it again rather than shipping five interchangeable posters.',
      ],
    };
  }

  const remaining = [...usable];
  const take = (predicate: (s: ArchitectScreen) => boolean): ArchitectScreen | undefined => {
    const pool = remaining.filter(predicate);
    if (!pool.length) return undefined;
    const best = pool.sort((a, b) => combined(b) - combined(a))[0];
    remaining.splice(remaining.indexOf(best), 1);
    return best;
  };
  const combined = (s: ArchitectScreen): number => 0.55 * s.shelfScore + 0.45 * strengthOf(s);

  const deck: DeckSlot[] = [];
  const push = (job: SlotJob, screen: ArchitectScreen, extra?: string): void => {
    deck.push({
      position: deck.length + 1,
      job,
      screenIndex: screen.index,
      label: screen.label,
      brief: JOB_BRIEF[job],
      evidence: evidenceFor(screen, extra),
    });
  };

  const hook = take((s) => strengthOf(s) >= CLAIM_WEIGHT.supported);
  if (hook) push('hook', hook, 'best combination of shelf legibility and a claim you can defend');

  const proof = take((s) => strengthOf(s) >= CLAIM_WEIGHT.supported);
  if (proof) push('proof', proof, 'strongest remaining claim');

  const closeSlot = usable.length >= 5 && remaining.length >= 2;
  const featurePool = closeSlot ? remaining.slice(0, remaining.length - 1) : remaining;
  for (const s of [...featurePool].sort((a, b) => b.shelfScore - a.shelfScore)) {
    remaining.splice(remaining.indexOf(s), 1);
    push('feature', s, 'most readable of the screens left');
  }
  if (closeSlot && remaining.length) push('close', remaining[0]!);

  notes.push(
    'The first two slots are what the shelf shows; the rest are only seen by someone who already opened the listing.',
  );
  if (screens.length > deck.length) {
    notes.push(`${screens.length - deck.length} screen(s) left out of the deck; the report above says why for each.`);
  }

  return { verdict: 'funnel', deck, dropped, missing, notes };
}
