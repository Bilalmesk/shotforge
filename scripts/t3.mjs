import { demoProject, TARGETS_BY_ID } from '../packages/core/dist/index.js';
import { mockScreenDataUrl } from '../packages/agent/src/host.ts';
import { analyzeProject, improveScreen, applyImprovement } from '../packages/agent/src/shelf.ts';
const p = demoProject(); const t = TARGETS_BY_ID['appstore-iphone-6.9'];
const shot = await mockScreenDataUrl('finance', 1179);
for (const s of p.screens) s.media = { src: shot };
const before = await analyzeProject(p, t, 'en', 157);
console.log('BEFORE set', before.set.score, before.screens.map((s) => s.score).join(','), 'detail', before.screens[0].metrics.subjectDetail);
let w = p; const t0 = Date.now();
for (let i = 0; i < 2; i++) {
  const imp = await improveScreen(w, i, t, 'en', 157, 240);
  console.log(`screen ${imp.screen}: ${imp.before} -> ${imp.after} via ${imp.best.themeId}/${imp.best.layout} tried ${imp.tried}`);
  w = applyImprovement(w, i, 'en', imp.best);
}
const after = await analyzeProject(w, t, 'en', 157);
console.log('AFTER set', after.set.score, after.screens.map((s) => s.score).join(','), 'in', Date.now() - t0, 'ms');
