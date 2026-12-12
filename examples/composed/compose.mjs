import { createCanvas } from '@napi-rs/canvas';
import { mkdir, writeFile } from 'node:fs/promises';
import { createProject, paintScreen, TARGETS_BY_ID } from '../packages/core/dist/index.js';
import { registerFonts, mockScreenDataUrl, loadImageFromSource } from '../packages/agent/src/host.ts';

registerFonts();
const target = TARGETS_BY_ID['play-phone'];
const shot = await mockScreenDataUrl('finance', 1179);
const shot2 = await mockScreenDataUrl('habits', 1179);
const shot3 = await mockScreenDataUrl('recipes', 1179);
const images = {
  a: await loadImageFromSource(shot),
  b: await loadImageFromSource(shot2),
  c: await loadImageFromSource(shot3),
};

const scenes = {
  'ex-bento': {
    theme: 'aurora',
    background: { kind: 'gradient', colors: ['#0b0f1a', '#111a2e', '#05070d'], angle: 160 },
    layers: [
      { kind: 'text', x: 0.08, y: 0.06, w: 0.84, text: 'Everything in one place', fill: '#f4f6ff', font: { family: 'Inter', weight: 800, size: 104, tracking: -0.03 } },
      { kind: 'rect', x: 0.08, y: 0.2, w: 0.4, h: 0.24, fill: '#151d33', radius: 0.12 },
      { kind: 'image', x: 0.1, y: 0.215, w: 0.16, h: 0.21, src: 'a', radius: 0.1, fit: 'cover' },
      { kind: 'text', x: 0.28, y: 0.24, w: 0.18, text: '4 accounts', fill: '#ffffff', font: { family: 'Inter', weight: 700, size: 42 } },
      { kind: 'text', x: 0.28, y: 0.285, w: 0.18, text: 'one view', fill: '#8fa0c4', font: { family: 'Inter', weight: 400, size: 32 } },
      { kind: 'rect', x: 0.52, y: 0.2, w: 0.4, h: 0.24, fill: '#ffb020', radius: 0.12 },
      { kind: 'text', x: 0.56, y: 0.235, w: 0.32, text: '24,860', fill: '#1a1206', font: { family: 'Archivo Black', weight: 400, size: 92, tracking: -0.04 } },
      { kind: 'text', x: 0.56, y: 0.33, w: 0.32, text: 'total balance', fill: '#4a3712', font: { family: 'Inter', weight: 600, size: 30 } },
      { kind: 'rect', x: 0.08, y: 0.47, w: 0.84, h: 0.46, fill: '#101728', radius: 0.06 },
      { kind: 'device', x: 0.12, y: 0.5, w: 0.36, h: 0.4, src: 'a', tilt: -6 },
      { kind: 'image', x: 0.52, y: 0.5, w: 0.36, h: 0.18, src: 'c', radius: 0.08, fit: 'cover' },
      { kind: 'chip', x: 0.52, y: 0.71, text: 'NEW', fill: '#3ddc84', font: { family: 'JetBrains Mono', weight: 700, size: 30 } },
      { kind: 'line', x: 0.52, y: 0.79, w: 0.36, fill: 'rgba(255,255,255,0.25)', stroke: { color: 'rgba(255,255,255,0.25)', width: 2 } },
      { kind: 'text', x: 0.52, y: 0.81, w: 0.36, text: 'Rent split, settled', fill: '#8fa0c4', font: { family: 'Inter', weight: 400, size: 28 } },
    ],
  },
  'ex-compare': {
    theme: 'slatepro',
    background: { kind: 'grid', colors: ['#0a0d14', '#1c2536'], pitch: 72, intensity: 0.5 },
    layers: [
      { kind: 'text', x: 0.08, y: 0.05, w: 0.84, text: 'Before', fill: '#ffffff', font: { family: 'Space Grotesk', weight: 700, size: 60 } },
      { kind: 'text', x: 0.08, y: 0.09, w: 0.84, text: 'after', fill: '#ff6b3d', font: { family: 'Instrument Serif', weight: 400, size: 96, italic: true } },
      { kind: 'line', x: 0.5, y: 0.2, w: 0.0, stroke: { color: 'rgba(255,255,255,0.2)', width: 2 } },
      { kind: 'device', x: 0.06, y: 0.24, w: 0.38, h: 0.62, src: 'a', tilt: -4, opacity: 0.55 },
      { kind: 'device', x: 0.56, y: 0.24, w: 0.38, h: 0.62, src: 'a', tilt: 4 },
      { kind: 'text', x: 0.06, y: 0.88, w: 0.38, text: '12 taps', fill: '#8d9ab0', font: { family: 'JetBrains Mono', weight: 500, size: 34 } },
      { kind: 'text', x: 0.56, y: 0.88, w: 0.38, text: '2 taps', fill: '#ff6b3d', font: { family: 'JetBrains Mono', weight: 700, size: 34 } },
    ],
  },
  'ex-poster-ar': {
    theme: 'saffron',
    background: { kind: 'gradient', colors: ['#1b0f0a', '#3a1712', '#0d0605'], angle: 200 },
    layers: [
      { kind: 'text', x: 0.08, y: 0.08, w: 0.84, text: 'محطة القطار', fill: '#ffb020', font: { family: 'Cairo', weight: 700, size: 120 }, rotation: -4 },
      { kind: 'text', x: 0.08, y: 0.19, w: 0.84, text: '07:28', fill: '#fff4e2', font: { family: 'Archivo Black', weight: 400, size: 150, tracking: -0.05 } },
      { kind: 'rect', x: 0.08, y: 0.34, w: 0.84, h: 0.02, fill: '#ffb020' },
      { kind: 'device', x: 0.24, y: 0.38, w: 0.52, h: 0.56, src: 'a', tilt: 8 },
    ],
  },
};

await mkdir('/downloads/examples', { recursive: true });
for (const [name, scene] of Object.entries(scenes)) {
  const project = createProject({ name, appName: 'Ledger', themeId: scene.theme, screens: [{}] });
  const screen = { ...project.screens[0], layers: scene.layers, background: scene.background };
  const next = { ...project, screens: [screen] };
  const canvas = createCanvas(target.width, target.height);
  paintScreen(canvas.getContext('2d'), { project: next, screen, target, locale: project.defaultLocale, index: 0, total: 1, images });
  await writeFile(`/downloads/examples/${name}.png`, canvas.encodeSync('png'));
  await writeFile(`/tmp/${name}.jpg`, canvas.encodeSync('jpeg', 92));
  console.log(name, target.width, target.height);
}
