import { describe, expect, it } from 'vitest';
import { scoreScreen, scoreSet, type ScreenMetrics } from '../src/shelf.js';

const metrics = (over: Partial<ScreenMetrics> = {}): ScreenMetrics => ({
  headlineArcmin: 18,
  contrast: 8,
  subjectDetail: 0.6,
  words: 6,
  inkCoverage: 0.2,
  truncated: false,
  ...over,
});

describe('a truncated headline sinks the set', () => {
  it('scores the screen zero', () => {
    expect(scoreScreen(metrics({ truncated: true })).score).toBe(0);
  });

  it('sinks the set even when every other screen is perfect', () => {
    const good = [metrics(), metrics(), metrics()].map((m) => scoreScreen(m));
    expect(scoreSet(good).score).toBeGreaterThan(0);
    // One screen cut its own words off: good contrast and a tidy word count
    // must not rescue it, and the set is only as good as its weakest screen.
    const withCut = [...good.slice(1), scoreScreen(metrics({ truncated: true }))];
    expect(scoreSet(withCut).score).toBe(0);
  });
});
