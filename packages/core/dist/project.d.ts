import type { Copy, Locale, Project, ResolvedCopy, Screen, Theme } from './types.js';
export declare function newId(prefix?: string): string;
export interface CreateProjectOptions {
    name?: string;
    appName?: string;
    themeId?: string;
    device?: Project['device'];
    locales?: Locale[];
    screens?: Partial<Screen>[];
}
export declare function createProject(opts?: CreateProjectOptions): Project;
/** A demo project that shows off the engine; used by the site and the MCP example. */
export declare function demoProject(): Project;
export declare function resolveTheme(project: Project, screen?: Screen): Theme;
/** Locale fallback: requested locale, then project default, then the first one
 * that has copy. Marks the result so the UI can warn about untranslated screens. */
export declare function resolveCopy(project: Project, screen: Screen, locale: string): ResolvedCopy;
export declare function setCopy(screen: Screen, locale: string, copy: Partial<Copy>): Screen;
export declare function addScreen(project: Project, screen?: Partial<Screen>): Project;
export declare function moveScreen(project: Project, from: number, to: number): Project;
export declare function duplicateScreen(project: Project, index: number): Project;
export declare function removeScreen(project: Project, index: number): Project;
export interface ValidationIssue {
    level: 'error' | 'warn';
    message: string;
    screenId?: string;
}
/** Structural checks an agent or the editor can run before exporting. */
export declare function validateProject(project: Project): ValidationIssue[];
/** Tolerant loader: fills missing fields so older files keep opening. */
export declare function normalizeProject(input: unknown): Project;
export declare const DEFAULT_TARGET: import("./types.js").StoreTarget;
