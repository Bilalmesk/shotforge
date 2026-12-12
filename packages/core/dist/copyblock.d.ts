import type { Ctx, Scene } from './types.js';
export interface CopyRect {
    x: number;
    y: number;
    w: number;
    h: number;
}
export interface CopyOptions {
    align?: 'left' | 'center' | 'right';
    anchor?: 'top' | 'bottom';
    maxHeadlineLines?: number;
    headlineScale?: number;
    showBadge?: boolean;
    showSubhead?: boolean;
    headlineFill?: string;
    subheadFill?: string;
    badgeStyle?: {
        bg: string;
        ink: string;
    };
    gap?: number;
}
export interface CopyResult {
    height: number;
    headlineSize: number;
    lines: string[];
}
/**
 * The one place screenshot copy is laid out. Every layout calls this, so badge,
 * headline and subhead share the same rhythm and the same fit rules.
 */
export declare function drawCopy(scene: Scene, rect: CopyRect, opts?: CopyOptions): CopyResult;
/** A kicker line in the badge typeface, used by editorial layouts. */
export declare function drawKicker(scene: Scene, text: string, x: number, y: number, opts?: {
    color?: string;
    size?: number;
    align?: 'left' | 'center' | 'right';
    tracking?: number;
}): number;
export declare function hairline(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, color: string, width?: number): void;
