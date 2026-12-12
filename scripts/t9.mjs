import { demoProject, TARGETS_BY_ID } from '../packages/core/dist/index.js';
import { mockScreenDataUrl } from '../packages/agent/src/host.ts';
import { shelfRender } from '../packages/agent/src/shelf.ts';
const p = demoProject(); const t = TARGETS_BY_ID['appstore-iphone-6.9'];
const shots = await Promise.all([0,1,2,3].map(v => mockScreenDataUrl('finance',1179,v)));
p.screens.forEach((s,i)=>{s.media={src:shots[i]};});
for (const layout of ['quote','split-diagonal','hero-top']) {
  const cand = { ...p.screens[0], themeId:'aurora', layout };
  const probe = { ...p, screens: p.screens.map((s,i)=> i===0?cand:s) };
  const r = await shelfRender(probe, cand, t, 'en', 157, 0);
  const b = r.device;
  console.log(layout, 'canvas', r.pixels.width, r.pixels.height, 'device', b && {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.w),h:Math.round(b.h), right: Math.round(b.x+b.w), bottom: Math.round(b.y+b.h)});
}
