import { writeFile } from 'node:fs/promises';
import { importScreenshots } from '../packages/agent/src/import.ts';
import { analyzeProject, improveSet, shelfRender } from '../packages/agent/src/shelf.ts';
import { TARGETS_BY_ID } from '../packages/core/dist/index.js';
const t = TARGETS_BY_ID['appstore-iphone-6.9'];
const r = await importScreenshots(['/downloads/1002920735-e2a40137-dbb72dd5.jpg','/downloads/1002920727-6ab8cc53-5a9f6c8b.jpg'], { app: 'ONCF Live', name: 'ONCF import' });
const a = await analyzeProject(r.project, t, 'en', 157);
console.log('set', a.set.score, a.set.notes);
const run = await improveSet(r.project, t, 'en', 157, 240);
console.log('after', run.after.score, JSON.stringify(run.steps.map(s=>({n:s.screen,theme:s.best.themeId,layout:s.best.layout,after:s.after}))));
for (let i=0;i<run.project.screens.length;i++) {
  const s = await shelfRender(run.project, run.project.screens[i], t, 'en', 314, i);
  await writeFile(`/downloads/shelf/import-${i+1}.png`, s.canvas.encodeSync('png'));
}
const big = await shelfRender(run.project, run.project.screens[0], t, 'en', 1179, 0);
await writeFile('/downloads/shelf/import-full.png', big.canvas.encodeSync('png'));
console.log('wrote renders');
