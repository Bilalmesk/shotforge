import type { Ctx, FontRef, TypeStyle } from './types.js';
export declare function fontString(font: FontRef, size: number): string;
export declare function styleFont(style: TypeStyle, size: number): string;
export declare function measure(ctx: Ctx, text: string, font: string): number;
export declare function wrapLines(ctx: Ctx, text: string, font: string, maxWidth: number): string[];
export interface FitResult {
    lines: string[];
    fontSize: number;
    /** Height of the block in px. */
    height: number;
    truncated: boolean;
}
/**
 * Shrink-to-fit a text block: biggest size at or below `maxSize` where the copy
 * fits `maxLines` inside `maxWidth`, then hard-truncate at the minimum size.
 */
export declare function fitText(ctx: Ctx, text: string, style: TypeStyle, maxWidth: number, maxLines: number, opts?: {
    maxSize?: number;
    minSize?: number;
    scale?: number;
}): FitResult;
/** Draw lines with letter tracking, which canvas does not expose portably. */
export declare function drawTrackedLine(ctx: Ctx, text: string, x: number, y: number, trackingEm: number, size: number, align?: 'left' | 'center' | 'right'): void;
export declare function trackedWidth(ctx: Ctx, text: string, trackingEm: number, size: number): number;
export interface TextBlockOptions {
    x: number;
    y: number;
    width: number;
    align: 'left' | 'center' | 'right';
    maxLines: number;
    maxSize?: number;
    minSize?: number;
    scale?: number;
    fill: string | any;
    /** 'top' anchors the first baseline region at y, 'bottom' stacks upward. */
    anchor?: 'top' | 'bottom';
    lineHeightOverride?: number;
}
/** Draw a fitted text block and return the space it occupied. */
export declare function drawTextBlock(ctx: Ctx, text: string, style: TypeStyle, o: TextBlockOptions): {
    height: number;
    fontSize: number;
    lines: string[];
};
