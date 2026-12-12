/**
 * Device containment audit.
 *
 * Renders every layout at every portrait target and reports where the device
 * shell actually lands, so "the phone is falling out of the frame" is a number
 * rather than an opinion. The rule: a device's tilted bounding box must sit
 * inside the canvas margin (the same 6.6% grid the copy uses).
 */
import { createCanvas } from '@napi-rs/canvas';
import {
  beginDeviceAudit,
  endDeviceAudit,
  demoProject,
  LAYOUTS,
  LAYOUT_LABELS,
  TARGETS_BY_ID,
  THEMES,
  paintScreen,
  type LayoutId,
  type StoreTarget,
} from '../packages/core/dist/index.js';
import { registerFonts } from '../packages/agent/src/host.js';

registerFonts();

const MARGIN = 0.066;
const TOLERANCE = 2; // px, for sub-pixel rounding at reference size

type Hit = { x: number; y: number; w: number; h: number; tilt: number };

const targets = Object.values(TARGETS_BY_ID).filter(
  (t: StoreTarget) => t.orientation === 'portrait' && t.id !== 'play-feature-graphic',
);
const layouts = Object.keys(LAYOUTS) as LayoutId[];

let failures = 0;
const rows: string[] = [];

for (const target of targets) {
  for (const layout of layouts) {
    const project = demoProject();
    project.device = target.device;
    const screen = project.screens[0]!;
    project.screens = [{ ...screen, layout, themeId: 'aurora' }];
    project.settings.grain = 0;

    const hits: Hit[] = [];
    beginDeviceAudit((box) => hits.push(box));
    const canvas = createCanvas(target.width, target.height);
    paintScreen(canvas.getContext('2d') as any, {
      project,
      screen: project.screens[0]!,
      target,
      locale: 'en',
      index: 0,
      total: 1,
    });
    endDeviceAudit();

    if (!hits.length) {
      rows.push(`  ${target.id.padEnd(22)} ${layout.padEnd(14)} (no device)`);
      continue;
    }

    const m = target.width * MARGIN;
    const left = m - TOLERANCE;
    const right = target.width - m + TOLERANCE;
    const top = m - TOLERANCE;
    const bottom = target.height - m + TOLERANCE;

    const bad = hits.filter((h) => h.x < left || h.y < top || h.x + h.w > right || h.y + h.h > bottom);
    if (bad.length) {
      failures++;
      const worst = bad[0]!;
      const over = [
        worst.x < left ? `left ${(left - worst.x).toFixed(0)}px` : '',
        worst.y < top ? `top ${(top - worst.y).toFixed(0)}px` : '',
        worst.x + worst.w > right ? `right ${(worst.x + worst.w - right).toFixed(0)}px` : '',
        worst.y + worst.h > bottom ? `bottom ${(worst.y + worst.h - bottom).toFixed(0)}px` : '',
      ]
        .filter(Boolean)
        .join(', ');
      rows.push(`  ${target.id.padEnd(22)} ${layout.padEnd(14)} FAIL  over ${over}`);
    }
  }
}

// Second pass: every theme at its own default layout, because a theme can
// carry its own frame tilt, which changes the shell's footprint.
for (const theme of THEMES) {
  for (const target of targets.filter((t: StoreTarget) => t.id === 'appstore-iphone-6.9' || t.id === 'play-phone')) {
    const project = demoProject();
    project.device = target.device;
    project.themeId = theme.id;
    project.settings.grain = 0;
    project.screens = [{ ...project.screens[0]!, themeId: theme.id, layout: undefined }];
    const hits: Hit[] = [];
    beginDeviceAudit((box) => hits.push(box));
    const canvas = createCanvas(target.width, target.height);
    paintScreen(canvas.getContext('2d') as any, { project, screen: project.screens[0]!, target, locale: 'en', index: 0, total: 1 });
    endDeviceAudit();
    if (!hits.length) continue;
    const m = target.width * MARGIN;
    const bad = hits.filter(
      (h) =>
        h.x < m - TOLERANCE ||
        h.y < m - TOLERANCE ||
        h.x + h.w > target.width - m + TOLERANCE ||
        h.y + h.h > target.height - m + TOLERANCE,
    );
    if (bad.length) {
      failures++;
      rows.push(`  ${target.id.padEnd(22)} ${('theme:' + theme.id).padEnd(14)} FAIL`);
    }
  }
}

if (rows.length) console.log(rows.join('\n'));
console.log(`\n${layouts.length} layouts x ${targets.length} targets + ${THEMES.length} themes: ${failures} containment failures`);
console.log(LAYOUT_LABELS['hero-top'] ? '' : '');
process.exit(failures ? 1 : 0);
