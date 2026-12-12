import { demoProject, TARGETS_BY_ID } from '../packages/core/dist/index.js';
import { mockScreenDataUrl } from '../packages/agent/src/host.ts';
import { improveSet } from '../packages/agent/src/shelf.ts';
const p = demoProject(); const t = TARGETS_BY_ID['appstore-iphone-6.9'];
const shots = await Promise.all([0,1,2,3].map(v => mockScreenDataUrl('finance',1179,v)));
p.screens.forEach((s,i)=>{s.media={src:shots[i]};});
const run = await improveSet(p, t, 'en', 157, 240);
console.log(JSON.stringify(run.steps.map(s=>({n:s.screen,before:s.before,after:s.after,theme:s.best.themeId,layout:s.best.layout})),null,0));
