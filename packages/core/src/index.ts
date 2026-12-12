/**
 * Shotforge core: the project model, the theme library, and the renderer.
 *
 * Pure TypeScript with a canvas-2D dependency only, so the same code paints
 * the editor preview, the Node export and the MCP server output.
 */
export * from './types.js';
export * from './specs.js';
export * from './themes.js';
export * from './project.js';
export * from './export.js';
export * from './render.js';
export * from './color.js';
export * from './shapes.js';
export * from './text.js';
export * from './frames.js';
export * from './background.js';
export * from './decor.js';
export * from './copyblock.js';
export * from './layouts.js';
export * from './layers.js';
export * from './typography.js';
export * from './shelf.js'
export * from './architect.js';
export * from './screenshot.js';
export { beginCopyAudit, endCopyAudit } from './copyblock.js';
export * from './mockapp.js';
