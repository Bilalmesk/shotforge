import { createCanvas } from '@napi-rs/canvas';
import { writeFile } from 'node:fs/promises';
import { demoProject, TARGETS_BY_ID, THEMES, paintScreen, type Ctx } from '../packages/core/dist/index.js';
import { mockScreenDataUrl, registerFonts, loadImageFromSource } from '../packages/agent/src/host.js';

const families = registerFonts();
console.log('families', families.join(', '));

const probe = createCanvas(10, 10).getContext('2d') as any;
for (const w of [400, 600, 800]) {
  probe.font = `${w} 40px "Inter", sans-serif`;
  console.log('Inter', w, probe.measureText('Handgloves').width.toFixed(2));
}

const project = demoProject();
project.screens[0]!.media = { src: await mockScreenDataUrl('finance', 1179) };
const img = await loadImageFromSource(project.screens[0]!.media!.src!);
const target = TARGETS_BY_ID['preview-phone']!;
const only = process.argv[2];
for (const theme of THEMES) {
  if (only && !only.split(',').includes(theme.id)) continue;
  const p = { ...project, themeId: theme.id };
  const canvas = createCanvas(target.width, target.height);
  const cx = canvas.getContext('2d') as unknown as Ctx;
  paintScreen(cx, { project: p, screen: p.screens[0]!, target, locale: 'en', image: img, index: 0, total: 4 });
  const buf = canvas.encodeSync('jpeg', 92);
  await writeFile(`/tmp/test-${theme.id}.jpg`, buf);
  console.log(theme.id, buf.byteLength);
}
