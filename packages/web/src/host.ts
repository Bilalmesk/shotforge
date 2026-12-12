import JSZip from 'jszip';
import {
  drawMockApp,
  paintScreen,
  planExports,
  type Ctx,
  type ExportFormat,
  type ImageSource,
  type MockAppKind,
  type Project,
  type Screen,
  type StoreTarget,
} from '@shotforge/core';

const cache = new Map<string, HTMLImageElement>();

export function getImage(src?: string): Promise<ImageSource | undefined> {
  if (!src) return Promise.resolve(undefined);
  const hit = cache.get(src);
  if (hit) return Promise.resolve(hit);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      cache.set(src, img);
      resolve(img);
    };
    img.onerror = () => resolve(undefined);
    img.src = src;
  });
}

export interface PaintArgs {
  project: Project;
  screen: Screen;
  target: StoreTarget;
  locale: string;
  index: number;
}

/** Paint one screen into a canvas at the target's exact pixel size. */
export async function paintInto(canvas: HTMLCanvasElement, args: PaintArgs): Promise<void> {
  const { project, screen, target, locale, index } = args;
  canvas.width = target.width;
  canvas.height = target.height;
  const ctx = canvas.getContext('2d') as unknown as Ctx | null;
  if (!ctx) return;
  const image = await getImage(screen.media?.src);
  paintScreen(ctx, { project, screen, target, locale, image, index, total: project.screens.length });
}

/** Small preview for the screen strip. */
export async function paintThumb(canvas: HTMLCanvasElement, args: PaintArgs, width = 148): Promise<void> {
  const height = Math.round((width * args.target.height) / args.target.width);
  const scale = width / args.target.width;
  const { project, screen, target, locale, index } = args;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d') as unknown as Ctx | null;
  if (!ctx) return;
  ctx.save();
  ctx.scale(scale, scale);
  const image = await getImage(screen.media?.src);
  paintScreen(ctx, { project, screen, target, locale, image, index, total: project.screens.length });
  ctx.restore();
}

export async function mockScreenDataUrl(kind: MockAppKind, width = 1179): Promise<string> {
  const height = Math.round((width * 2556) / 1179);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d') as unknown as Ctx | null;
  if (!ctx) return '';
  drawMockApp(ctx, width, height, kind);
  return canvas.toDataURL('image/png');
}

function toBlob(canvas: HTMLCanvasElement, format: ExportFormat, quality = 0.95): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('canvas export failed'))),
      format === 'png' ? 'image/png' : 'image/jpeg',
      quality,
    );
  });
}

export interface BrowserExportOptions {
  targets?: string[];
  locales?: string[];
  format: ExportFormat;
  onProgress?: (done: number, total: number, label: string) => void;
}

/** Render the whole set and package it as a ZIP, in the browser. */
export async function exportZip(project: Project, opts: BrowserExportOptions): Promise<{ blob: Blob; count: number }> {
  const jobs = planExports(project, { targets: opts.targets, locales: opts.locales, format: opts.format });
  const zip = new JSZip();
  const canvas = document.createElement('canvas');
  let done = 0;
  for (const job of jobs) {
    await paintInto(canvas, {
      project,
      screen: job.screen,
      target: job.target,
      locale: job.locale,
      index: job.screenIndex,
    });
    const blob = await toBlob(canvas, job.format);
    zip.file(`${job.dir}/${job.filename}`, blob);
    done += 1;
    opts.onProgress?.(done, jobs.length, job.filename);
  }
  zip.file(
    'shotforge-manifest.json',
    JSON.stringify(
      {
        project: project.name,
        app: project.app.name,
        theme: project.themeId,
        generatedAt: new Date().toISOString(),
        files: jobs.map((j) => ({ path: `${j.dir}/${j.filename}`, width: j.width, height: j.height, store: j.target.store, target: j.target.id })),
      },
      null,
      2,
    ),
  );
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  return { blob, count: jobs.length };
}

export async function downloadSingle(canvas: HTMLCanvasElement, format: ExportFormat, name: string): Promise<void> {
  const blob = await toBlob(canvas, format);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
