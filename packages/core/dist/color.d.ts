/** Small colour toolkit. Everything works on hex strings and returns hex or
 * rgba() so palettes stay readable in theme data. */
export declare function parseHex(hex: string): [number, number, number];
export declare function toHex(rgb: [number, number, number]): string;
export declare function alpha(color: string, a: number): string;
export declare function mix(a: string, b: string, t: number): string;
export declare function lighten(c: string, t: number): string;
export declare function darken(c: string, t: number): string;
export declare function luminance(c: string): number;
export declare function contrastRatio(a: string, b: string): number;
/** Pick black or white ink for a background, whichever reads better. */
export declare function readableInk(bg: string, light?: string, dark?: string): string;
/** Deterministic pseudo-random in [0,1) so a render is reproducible. */
export declare function rand(seed: number): number;
