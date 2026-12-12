import type { Ctx, DeviceSpec, FrameStyle, ImageSource, ScreenMedia } from './types.js';
export interface FrameRect {
    x: number;
    y: number;
    w: number;
    h: number;
}
export interface DrawDeviceOptions {
    rect: FrameRect;
    device: DeviceSpec;
    frame: FrameStyle;
    image?: ImageSource;
    media?: ScreenMedia;
    showFrame?: boolean;
    tint?: number;
    shadow?: number;
}
/**
 * Draw a device with the screenshot inside it. The shell, bezel, island and
 * buttons are procedural, so frames stay crisp at every export size and no
 * vendor artwork is redistributed.
 */
export declare function drawDevice(ctx: Ctx, o: DrawDeviceOptions): void;
/** Geometry helper: fit a device shell of a given screen aspect into a box. */
export declare function deviceBox(aspect: number, box: FrameRect, opts?: {
    bezelRatio?: number;
    align?: 'center' | 'top' | 'bottom';
    scale?: number;
}): FrameRect;
