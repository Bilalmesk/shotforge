import type { Ctx } from './types.js';
export declare function roundRectPath(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void;
export declare function fillRoundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string | any): void;
export declare function strokeRoundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, stroke: string, width?: number): void;
/** A soft organic blob, used by mesh and sticker decorations. */
export declare function blobPath(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, seed?: number, points?: number): void;
export declare function starPath(ctx: Ctx, cx: number, cy: number, outer: number, inner: number, points?: number, rotation?: number): void;
/** A horizontal band with a slanted end, for ribbons and diagonal splits. */
export declare function slantedBandPath(ctx: Ctx, x: number, y: number, w: number, h: number, skew: number): void;
