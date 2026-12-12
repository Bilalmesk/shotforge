import { demoProject, TARGETS_BY_ID, LAYOUTS, resolveCopy } from '../packages/core/dist/index.js';
import { mockScreenDataUrl } from '../packages/agent/src/host.ts';
import { measureScreenAtShelf } from '../packages/agent/src/shelf.ts';
const p = demoProject(); const t = TARGETS_BY_ID['appstore-iphone-6.9'];
const shot = await mockScreenDataUrl('finance', 1179);
for (const s of p.screens) s.media = { src: shot };
const base = resolveCopy(p, p.screens[0], 'en');
for (const layout of ['hero-top', 'big-number']) {
  const cand = { ...p.screens[0], themeId: 'aurora', layout };
  const probe = { ...p, screens: p.screens.map((s, i) => (i === 0 ? cand : s)) };
  const r = await measureScreenAtShelf(probe, cand, t, 'en', 157, 0);
  console.log(layout, 'truncated', r.metrics.truncated, 'score', r.score.score, 'fits', r.score.scores.fits, 'headline', base.headline);
}
