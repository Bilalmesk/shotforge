import { blobPath } from './shapes.js';
import type { Ctx, Scene } from './types.js';
/** Decoration layer. Each entry is a placement plus a kind, so themes stay data. */
export declare function paintDecor(ctx: Ctx, scene: Scene): void;
/** A small sticker chip, used by several layouts for feature callouts. */
export declare function drawChip(ctx: Ctx, text: string, x: number, y: number, opts: {
    bg: string;
    ink: string;
    size: number;
    padX?: number;
    padY?: number;
    radius?: number;
    font?: string;
}): {
    w: number;
    h: number;
};
export { blobPath };
