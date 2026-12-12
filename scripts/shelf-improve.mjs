import { demoProject, TARGETS_BY_ID, SHELF_WIDTHS } from '../packages/core/dist/index.js';
import { improveScreen, applyImprovement, analyzeProject } from '../packages/agent/src/shelf.ts';

const project = demoProject();
const target = TARGETS_BY_ID['appstore-iphone-6.9'];
const w = SHELF_WIDTHS.appleNarrow;
const t0 = Date.now();
const before = await analyzeProject(project, target, 'en', w);
console.log('BEFORE set', before.set.score, 'screens', before.screens.map((s) => s.score).join(','));
let working = project;
for (let i = 0; i < working.screens.length; i++) {
  const imp = await improveScreen(working, i, target, 'en', w, 480);
  console.log(`screen ${imp.screen}: ${imp.before} -> ${imp.after} via ${imp.best.themeId}/${imp.best.layout} ("${imp.best.headline}") tried ${imp.tried}`);
  working = applyImprovement(working, i, 'en', imp.best);
}
const after = await analyzeProject(working, target, 'en', w);
console.log('AFTER set', after.set.score, 'screens', after.screens.map((s) => s.score).join(','));
console.log('notes:', after.set.notes.slice(0, 4));
console.log('elapsed ms', Date.now() - t0);
