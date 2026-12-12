import type { BackgroundSpec, Ctx, Palette } from './types.js';
/** Paint the theme background. Host-agnostic so browser and Node agree. */
export declare function paintBackground(ctx: Ctx, W: number, H: number, spec: BackgroundSpec, palette: Palette): void;
/** Deterministic film grain, drawn as sparse 1px specks. */
export declare function paintGrain(ctx: Ctx, W: number, H: number, strength: number): void;
