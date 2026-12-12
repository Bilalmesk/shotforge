import { demoProject, TARGETS_BY_ID } from '../packages/core/dist/index.js';
import { analyzeProject } from '../packages/agent/src/shelf.ts';
const p = demoProject(); const t = TARGETS_BY_ID['appstore-iphone-6.9'];
const a = await analyzeProject(p, t, 'en', 157);
for (const s of a.screens) console.log(s.index, JSON.stringify(s.metrics), JSON.stringify(s.scores), s.score);
console.log('set', a.set.score, a.set.weakest);
