import type { Ctx, ImageSource, Project, Scene, Screen, StoreTarget } from './types.js';
export interface RenderInput {
    project: Project;
    screen: Screen;
    target: StoreTarget;
    locale: string;
    image?: ImageSource;
    index?: number;
    total?: number;
}
/** Assemble the scene description every painter works from. */
export declare function buildScene(ctx: Ctx, input: RenderInput): Scene;
/**
 * Paint one screenshot at the exact store pixel size. The canvas IS the export:
 * nothing is drawn at preview scale and upscaled afterwards.
 */
export declare function paintScreen(ctx: Ctx, input: RenderInput): void;
