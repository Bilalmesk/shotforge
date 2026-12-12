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
export declare const STORE_FOLDERS: Record<StoreTarget['store'], string>;
/** Deterministic file name: index, headline slug, locale and pixel size, so a
 * bundle is sortable and you can see what you are uploading at a glance. */
export declare function exportFilename(job: Omit<ExportJob, 'filename'>): string;
export declare function planExports(project: Project, opts?: ExportOptions): ExportJob[];
export declare function summarizeJobs(jobs: ExportJob[]): {
    total: number;
    byTarget: Record<string, number>;
};
