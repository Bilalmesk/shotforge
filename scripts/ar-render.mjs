import { createCanvas } from '@napi-rs/canvas';
import { writeFile } from 'node:fs/promises';
import { demoProject, TARGETS_BY_ID, paintScreen } from '../packages/core/dist/index.js';
import { registerFonts, mockScreenDataUrl, loadImageFromSource } from '../packages/agent/src/host.ts';

registerFonts();
const target = TARGETS_BY_ID['preview-phone'];
const project = demoProject();
project.device = target.device;
project.themeId = 'saffron';
project.locales = [
  { code: 'en', label: 'English' },
  { code: 'ar', label: 'العربية', rtl: true },
];
project.defaultLocale = 'ar';
const screen = project.screens[0];
screen.copy.ar = {
  badge: 'واضح',
  headline: 'كل حساب في مكان واحد',
  subhead: 'الأرصدة والفواتير والمصاريف دون جداول',
  stat: '07:28',
  statLabel: 'آخر قطار الليلة',
};
screen.media = { src: await mockScreenDataUrl('finance', 1179) };
const image = await loadImageFromSource(screen.media.src);
const canvas = createCanvas(target.width, target.height);
paintScreen(canvas.getContext('2d'), { project, screen, target, locale: 'ar', image, index: 0, total: 1 });
await writeFile('/tmp/ar-rtl.jpg', canvas.encodeSync('jpeg', 94));

// same screen in duo-panel to check the column mirrors
screen.layout = 'duo-panel';
screen.themeId = 'splitpanel';
const c2 = createCanvas(target.width, target.height);
paintScreen(c2.getContext('2d'), { project, screen, target, locale: 'ar', image, index: 0, total: 1 });
await writeFile('/tmp/ar-duo.jpg', c2.encodeSync('jpeg', 94));
console.log('ok');
