import { createHash } from 'node:crypto';
import { createCanvas } from '@napi-rs/canvas';
import { describe, expect, it } from 'vitest';
import {
  THEMES,
  TARGETS_BY_ID,
  demoProject,
  paintScreen,
  type Ctx,
  type Project,
} from '@shotforge/core';
import { mockScreenDataUrl, registerFonts, loadImageFromSource, renderScreenImage, exportBundle } from '../src/host';

registerFonts();

const target = TARGETS_BY_ID['play-phone']!;

async function projectWithImage(): Promise<Project> {
  const project = demoProject();
  const src = await mockScreenDataUrl('finance', 720);
  project.screens = project.screens.map((s) => ({ ...s, media: { src, fit: 'cover' as const, zoom: 1 } }));
  return project;
}

function hash(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex').slice(0, 16);
}

function distinctColours(canvas: ReturnType<typeof createCanvas>): number {
  const ctx = canvas.getContext('2d');
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const seen = new Set<number>();
  for (let i = 0; i < data.length; i += 4 * 997) {
    seen.add((data[i]! << 16) | (data[i + 1]! << 8) | data[i + 2]!);
  }
  return seen.size;
}

describe('renderer', () => {
  it('paints every theme at the exact target size', async () => {
    const project = await projectWithImage();
    const image = await loadImageFromSource(project.screens[0]!.media!.src!);
    for (const theme of THEMES) {
      const canvas = createCanvas(target.width, target.height);
      const ctx = canvas.getContext('2d') as unknown as Ctx;
      expect(() =>
        paintScreen(ctx, { project: { ...project, themeId: theme.id }, screen: project.screens[0]!, target, locale: 'en', image, index: 0, total: 4 }),
      ).not.toThrow();
      expect(canvas.width).toBe(1080);
      expect(canvas.height).toBe(1920);
      // A blank or single-colour render would fail here.
      expect(distinctColours(canvas)).toBeGreaterThan(12);
    }
  });

  it('is deterministic: the same project renders the same bytes', async () => {
    const project = await projectWithImage();
    const a = await renderScreenImage(project, project.screens[0]!, target, 'en', 0, 'png');
    const b = await renderScreenImage(project, project.screens[0]!, target, 'en', 0, 'png');
    expect(hash(a.data)).toBe(hash(b.data));
  });

  it('renders the iPad and feature graphic orientations', async () => {
    const project = await projectWithImage();
    for (const id of ['appstore-ipad-13', 'play-tablet-10', 'play-feature-graphic']) {
      const t = TARGETS_BY_ID[id]!;
      const out = await renderScreenImage(project, project.screens[0]!, t, 'en', 0, 'png');
      expect(out.width).toBe(t.width);
      expect(out.height).toBe(t.height);
      expect(out.data.byteLength).toBeGreaterThan(5000);
    }
  });

  it('renders a whole set with a zip and correct file count', async () => {
    const project = await projectWithImage();
    const result = await exportBundle(project, {
      outDir: '/tmp/shotforge-test-out',
      targets: ['play-phone'],
      locales: ['en', 'es'],
      format: 'jpg',
      zipPath: '/tmp/shotforge-test-out/set.zip',
    });
    expect(result.summary.total).toBe(project.screens.length * 2);
    expect(result.zipPath).toBeTruthy();
    expect(result.bytes).toBeGreaterThan(10000);
  });
});
