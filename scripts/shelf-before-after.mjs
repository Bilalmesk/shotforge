import { createCanvas, loadImage } from '@napi-rs/canvas';
import { writeFile } from 'node:fs/promises';
import { demoProject, TARGETS_BY_ID } from '../packages/core/dist/index.js';
import { mockScreenDataUrl } from '../packages/agent/src/host.ts';
import { analyzeProject, improveSet } from '../packages/agent/src/shelf.ts';
import { shelfRender } from '../packages/agent/src/shelf.ts';

const base = TARGETS_BY_ID['appstore-iphone-6.9'];
const W = 157, Z = 4;
const project = demoProject();
// Each screen of the fixture shows its own view of the app, so the strip is a
// set of four screens rather than the same screen four times.
const shots = await Promise.all([0, 1, 2, 3].map((v) => mockScreenDataUrl('finance', 1179, v)));
project.screens.forEach((s, i) => { s.media = { src: shots[i] }; });

const before = await analyzeProject(project, base, 'en', W);
const run = await improveSet(project, base, 'en', W, 240);
const after = await analyzeProject(run.project, base, 'en', W);
console.log('before', before.set.score, 'after', after.set.score);

async function strip(proj, label, score) {
  const imgs = [];
  for (let i = 0; i < proj.screens.length; i++) {
    const r = await shelfRender(proj, proj.screens[i], base, 'en', W, i);
    imgs.push(r.canvas);
  }
  const w = W * Z, h = Math.round((w * base.height) / base.width);
  const canvas = createCanvas(w * imgs.length + 12 * (imgs.length + 1), h + 64);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0b0c10';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#e8ecf5';
  ctx.font = '600 20px "Inter", sans-serif';
  ctx.fillText(`${label} - set score ${score}`, 12, 30);
  imgs.forEach((img, i) => ctx.drawImage(img, 12 + i * (w + 12), 52, w, h));
  return canvas;
}

const a = await strip(project, 'Before', before.set.score);
const b = await strip(run.project, 'After the search', after.set.score);
const out = createCanvas(Math.max(a.width, b.width), a.height + b.height + 16);
const octx = out.getContext('2d');
octx.fillStyle = '#0b0c10';
octx.fillRect(0, 0, out.width, out.height);
octx.drawImage(a, 0, 0);
octx.drawImage(b, 0, a.height + 16);
await writeFile('/downloads/shelf/before-after.png', out.encodeSync('png'));
console.log('wrote /downloads/shelf/before-after.png', out.width, out.height);
