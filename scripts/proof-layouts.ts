/**
 * Layout proof sheet: one render per layout, same theme and screen, so a layout
 * can be judged on its own rather than through whatever theme happens to use it.
 */
import { createCanvas } from '@napi-rs/canvas';
import { writeFile } from 'node:fs/promises';
import { demoProject, LAYOUTS, TARGETS_BY_ID, paintScreen, type LayoutId } from '../packages/core/dist/index.js';
import { mockScreenDataUrl, registerFonts, loadImageFromSource } from '../packages/agent/src/host.js';

registerFonts();

const target = TARGETS_BY_ID['preview-phone']!;
const layouts = (process.argv[2] ? process.argv[2].split(',') : Object.keys(LAYOUTS)) as LayoutId[];

for (const layout of layouts) {
  const project = demoProject();
  project.device = target.device;
  project.themeId = 'aurora';
  project.settings.grain = 0;
  const screen = { ...project.screens[0]!, layout, themeId: 'aurora' };
  project.screens = [screen];
  screen.media = { src: await mockScreenDataUrl('finance', 1179) };
  const image = await loadImageFromSource(screen.media.src!);
  const canvas = createCanvas(target.width, target.height);
  paintScreen(canvas.getContext('2d') as any, { project, screen, target, locale: 'en', image, index: 0, total: 1 });
  await writeFile(`/tmp/layout-${layout}.jpg`, canvas.encodeSync('jpeg', 92));
  console.log(layout);
}
