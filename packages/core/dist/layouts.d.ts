import type { LayoutId, Scene } from './types.js';
type LayoutFn = (scene: Scene) => void;
export declare const LAYOUTS: Record<LayoutId, LayoutFn>;
export declare const LAYOUT_LABELS: Record<LayoutId, string>;
/** Paint the composed scene for a portrait target. */
export declare function paintLayout(scene: Scene, layout: LayoutId): void;
/** Landscape composition used for tablets: copy left, device right. */
export declare function paintLandscape(scene: Scene): void;
/** 1024x500 Play feature graphic: icon, name, tagline, device crop. */
export declare function paintFeatureGraphic(scene: Scene): void;
export {};
