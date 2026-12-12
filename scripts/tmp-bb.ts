import { createCanvas } from '@napi-rs/canvas';
import { writeFile } from 'node:fs/promises';
import { demoProject, TARGETS_BY_ID, THEMES_BY_ID, paintScreen, type Ctx } from '../packages/core/dist/index.js';
import { mockScreenDataUrl, registerFonts, loadImageFromSource } from '../packages/agent/src/host.js';
registerFonts();
const project = demoProject();
project.screens[0]!.media = { src: await mockScreenDataUrl('finance', 1179) };
const img = await loadImageFromSource(project.screens[0]!.media!.src!);
const target = TARGETS_BY_ID['preview-phone']!;
const base = THEMES_BY_ID['boldblock']!;
const variants: [string, any][] = [['decor', base], ['nodecor', { ...base, decor: [] }], ['nodecor-nobg', { ...base, decor: [], background: { kind: 'solid', colors: ['#f4f0e6'] } }]];
for (const [name, theme] of variants) {
  const canvas = createCanvas(target.width, target.height);
  const cx = canvas.getContext('2d') as unknown as Ctx;
  const p: any = { ...project, themeId: 'boldblock' };
  paintScreen(cx, { project: p, screen: p.screens[0]!, target, locale: 'en', image: img, index: 0, total: 4 });
  await writeFile(`/tmp/bb-${name}.jpg`, canvas.encodeSync('jpeg', 92));
  void theme;
}
