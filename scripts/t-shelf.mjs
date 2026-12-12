import { demoProject, TARGETS_BY_ID, SHELF_WIDTHS } from '../packages/core/dist/index.js';
import { measureScreenAtShelf } from '../packages/agent/src/shelf.ts';
const p = demoProject(); const t = TARGETS_BY_ID['appstore-iphone-6.9'];
const t0 = Date.now();
for (let i = 0; i < 50; i++) await measureScreenAtShelf(p, p.screens[0], t, 'en', 157, 0);
console.log('ms per candidate', ((Date.now() - t0) / 50).toFixed(1));
