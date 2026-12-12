import { createCanvas, loadImage } from '@napi-rs/canvas';
import { mkdir, writeFile } from 'node:fs/promises';
import {
  demoProject, paintScreen, TARGETS_BY_ID, shelfTarget, SHELF_WIDTHS,
  measureScreen, scoreScreen, scoreSet, rhythmPenalty, beginDeviceAudit, endDeviceAudit,
} from '../packages/core/dist/index.js';
import { registerFonts, mockScreenDataUrl, loadImageFromSource } from '../packages/agent/src/host.ts';

registerFonts();
const base = TARGETS_BY_ID['appstore-iphone-6.9'];
const W = SHELF_WIDTHS.appleNarrow;

const project = demoProject();
project.device = base.device;
const shot = await mockScreenDataUrl('finance', 1179);
const image = await loadImageFromSource(shot);
for (const s of project.screens) s.media = { src: shot };

function render(target, screen, idx, audit) {
  const canvas = createCanvas(target.width, target.height);
  const boxes = [];
  if (audit) beginDeviceAudit((b) => boxes.push(b));
  paintScreen(canvas.getContext('2d'), { project, screen, target, locale: 'en', image, index: idx, total: project.screens.length });
  if (audit) endDeviceAudit();
  return { canvas, boxes };
}

// 1. Direct shelf render vs a downscaled full-size render.
const full = render(base, project.screens[0], 0, false).canvas;
const small = render(shelfTarget(base, W), project.screens[0], 0, false).canvas;
const down = createCanvas(W, small.height);
down.getContext('2d').drawImage(full, 0, 0, W, small.height);
const a = small.getContext('2d').getImageData(0, 0, W, small.height);
const b = down.getContext('2d').getImageData(0, 0, W, small.height);
let diff = 0;
for (let i = 0; i < a.data.length; i++) diff += Math.abs(a.data[i] - b.data[i]);
console.log('mean per-channel difference, direct shelf vs downscaled:', (diff / a.data.length).toFixed(2), 'of 255');

// 2. Score the set at shelf width.
await mkdir('/downloads/shelf', { recursive: true });
const scores = [];
for (let i = 0; i < project.screens.length; i++) {
  const target = shelfTarget(base, W);
  const { canvas, boxes } = render(target, project.screens[i], i, true);
  const img = canvas.getContext('2d').getImageData(0, 0, target.width, target.height);
  const copyArea = { x: 0, y: 0, w: target.width, h: Math.round(target.height * 0.34) };
  const copy = project.screens[i].copy.en;
  const metrics = measureScreen({ shelf: img, device: boxes[0] ?? null, copyArea, copy });
  const scored = scoreScreen(metrics);
  scores.push(scored);
  await writeFile(`/downloads/shelf/screen-${i + 1}-${W}px.png`, canvas.encodeSync('png'));
  console.log(`screen ${i + 1}: arcmin ${metrics.headlineArcmin.toFixed(1)} contrast ${metrics.contrast} detail ${metrics.subjectDetail} words ${metrics.words} -> ${scored.score}`);
}
const set = scoreSet(scores, rhythmPenalty(scores.map((s) => s.metrics)));
console.log('SET SCORE', set.score, 'weakest', set.weakest);
for (const n of set.notes) console.log('  note:', n);

// A 4x blow-up so the 157px result can actually be looked at.
const strip = createCanvas(W * 4 * project.screens.length + 12 * (project.screens.length + 1), Math.round(W * 4 * base.height / base.width) + 24);
const sctx = strip.getContext('2d');
sctx.fillStyle = '#111';
sctx.fillRect(0, 0, strip.width, strip.height);
const h = Math.round((W * 4 * base.height) / base.width);
for (let i = 0; i < project.screens.length; i++) {
  const img = await loadImage(`/downloads/shelf/screen-${i + 1}-${W}px.png`);
  sctx.drawImage(img, 12 + i * (W * 4 + 12), 12, W * 4, h);
}
await writeFile('/downloads/shelf/strip-4x.png', strip.encodeSync('png'));
console.log('wrote /downloads/shelf');
