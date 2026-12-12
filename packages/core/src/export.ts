import { STORE_TARGETS, TARGETS_BY_ID } from './specs.js';
import type { Project, Screen, StoreTarget } from './types.js';

export type ExportFormat = 'jpg' | 'png';

export interface ExportJob {
  targetId: string;
  target: StoreTarget;
  locale: string;
  screenIndex: number;
  screen: Screen;
  /** Directory inside the export bundle. */
  dir: string;
  filename: string;
  width: number;
  height: number;
  format: ExportFormat;
}

export interface ExportOptions {
  targets?: string[];
  locales?: string[];
  format?: ExportFormat;
  /** Only export screens whose index is in this list. */
  screenIndexes?: number[];
}

export const STORE_FOLDERS: Record<StoreTarget['store'], string> = {
  appstore: 'app-store',
  googleplay: 'google-play',
  universal: 'preview',
};

function slug(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 42) || 'screen'
  );
}

/** Deterministic file name: index, headline slug, locale and pixel size, so a
 * bundle is sortable and you can see what you are uploading at a glance. */
export function exportFilename(job: Omit<ExportJob, 'filename'>): string {
  const index = String(job.screenIndex + 1).padStart(2, '0');
  const headline = job.screen.copy[job.locale]?.headline ?? job.screen.copy.en?.headline ?? '';
  return `${index}-${slug(headline)}-${job.locale}-${job.width}x${job.height}.${job.format}`;
}

export function planExports(project: Project, opts: ExportOptions = {}): ExportJob[] {
  const format = opts.format ?? 'jpg';
  const targets = (opts.targets?.length ? opts.targets.map((id) => TARGETS_BY_ID[id]).filter(Boolean) : STORE_TARGETS) as StoreTarget[];
  const locales = opts.locales?.length ? opts.locales : [project.defaultLocale];
  const jobs: ExportJob[] = [];
  for (const target of targets) {
    for (const locale of locales) {
      project.screens.forEach((screen, i) => {
        if (opts.screenIndexes && !opts.screenIndexes.includes(i)) return;
        if (screen.hidden) return;
        const partial = {
          targetId: target.id,
          target,
          locale,
          screenIndex: i,
          screen,
          dir: `${STORE_FOLDERS[target.store]}/${target.id}/${locale}`,
          width: target.width,
          height: target.height,
          format,
        };
        jobs.push({ ...partial, filename: exportFilename(partial) });
      });
    }
  }
  return jobs;
}

export function summarizeJobs(jobs: ExportJob[]): { total: number; byTarget: Record<string, number> } {
  const byTarget: Record<string, number> = {};
  for (const job of jobs) byTarget[job.targetId] = (byTarget[job.targetId] ?? 0) + 1;
  return { total: jobs.length, byTarget };
}
