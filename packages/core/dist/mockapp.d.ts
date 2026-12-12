import type { Ctx } from './types.js';
export type MockAppKind = 'finance' | 'habits' | 'recipes' | 'music';
/** Draw a plausible app screen so demos, tests and the gallery need no assets. */
export declare function drawMockApp(ctx: Ctx, W: number, H: number, kind?: MockAppKind): void;
export declare const MOCK_APP_KINDS: MockAppKind[];
