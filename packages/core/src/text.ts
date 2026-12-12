import type { Ctx, FontRef, TypeStyle } from './types.js';

const FALLBACK = 'Inter';

export function fontString(font: FontRef, size: number): string {
  const style = font.italic ? 'italic ' : '';
  return `${style}${font.weight} ${Math.max(1, size)}px "${font.family}", "${FALLBACK}", sans-serif`;
}

export function styleFont(style: TypeStyle, size: number): string {
  return fontString(style.font, size);
}

export function measure(ctx: Ctx, text: string, font: string): number {
  const prev = ctx.font;
  ctx.font = font;
  const w = ctx.measureText(text).width;
  ctx.font = prev;
  return w;
}

export function wrapLines(ctx: Ctx, text: string, font: string, maxWidth: number): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ');
  if (!words.length || !words[0]) return [];
  const lines: string[] = [];
  let line = '';
  const prev = ctx.font;
  ctx.font = font;
  for (const word of words) {
    const candidate = line ? line + ' ' + word : word;
    if (ctx.measureText(candidate).width <= maxWidth || !line) {
      line = candidate;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  ctx.font = prev;
  return lines;
}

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
export function fitText(
  ctx: Ctx,
  text: string,
  style: TypeStyle,
  maxWidth: number,
  maxLines: number,
  opts: { maxSize?: number; minSize?: number; scale?: number } = {},
): FitResult {
  const scale = opts.scale ?? 1;
  const maxSize = (opts.maxSize ?? style.size) * scale;
  // The floor is a fraction of the style's own size, never an absolute px
  // value: at a 157px shelf width an absolute floor would pin the type and the
  // composition would stop matching a downscaled full-size render.
  const minSize = Math.max(style.size * 0.18, (opts.minSize ?? style.size * 0.52) * scale);
  const apply = (t: string) => (style.uppercase ? t.toUpperCase() : t);
  const body = apply(text);
  let size = maxSize;
  let lines: string[] = [];
  let truncated = false;
  for (let guard = 0; guard < 40; guard++) {
    const font = styleFont(style, size);
    lines = wrapLines(ctx, body, font, maxWidth);
    if (lines.length <= maxLines) break;
    if (size <= minSize) {
      lines = lines.slice(0, maxLines);
      const last = lines[lines.length - 1] ?? '';
      lines[lines.length - 1] = last.replace(/[ ,.;:]?$/, '') + '…';
      truncated = true;
      break;
    }
    size = Math.max(minSize, size * 0.94);
  }
  return { lines, fontSize: size, height: lines.length * size * style.lineHeight, truncated };
}

/** Draw lines with letter tracking, which canvas does not expose portably. */
export { hasRtlScript } from './typography.js';
import { hasRtlScript } from './typography.js';

export function drawTrackedLine(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  trackingEm: number,
  size: number,
  align: 'left' | 'center' | 'right' = 'left',
): void {
  const prevAlign = ctx.textAlign;
  // The canvas direction is state, and it outlives this call: every exit has to
  // put back what it found, or the next run inherits an RTL paragraph and its
  // punctuation and digits move.
  const dir = ctx as unknown as { direction?: string };
  const prevDirection = dir.direction;
  ctx.textAlign = 'left';
  const spacing = trackingEm * size;
  // Arabic must be laid out as one shaped run: per-character drawing would
  // break every join. Letter spacing is dropped for it instead.
  const shaped = hasRtlScript(text);
  const restore = (): void => {
    ctx.textAlign = prevAlign;
    if (shaped) dir.direction = prevDirection ?? 'ltr';
  };
  if (shaped) dir.direction = 'rtl';
  if (!spacing || shaped) {
    ctx.textAlign = align;
    ctx.fillText(text, x, y);
    restore();
    return;
  }
  const total = measure(ctx, text, ctx.font) + spacing * Math.max(0, text.length - 1);
  let cursor = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  for (const ch of text) {
    ctx.fillText(ch, cursor, y);
    cursor += measure(ctx, ch, ctx.font) + spacing;
  }
  restore();
}

export function trackedWidth(ctx: Ctx, text: string, trackingEm: number, size: number): number {
  return measure(ctx, text, ctx.font) + trackingEm * size * Math.max(0, text.length - 1);
}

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
export function drawTextBlock(
  ctx: Ctx,
  text: string,
  style: TypeStyle,
  o: TextBlockOptions,
): { height: number; fontSize: number; lines: string[] } {
  if (!text) return { height: 0, fontSize: 0, lines: [] };
  const fit = fitText(ctx, text, style, o.width, o.maxLines, {
    maxSize: o.maxSize,
    minSize: o.minSize,
    scale: o.scale,
  });
  const lh = fit.fontSize * (o.lineHeightOverride ?? style.lineHeight);
  const height = fit.lines.length * lh;
  const startY = o.anchor === 'bottom' ? o.y - height : o.y;
  ctx.save();
  ctx.font = styleFont(style, fit.fontSize);
  ctx.textBaseline = 'top';
  ctx.fillStyle = o.fill;
  fit.lines.forEach((line, i) => {
    const baselineY = startY + i * lh + lh * 0.06;
    const ax = o.align === 'center' ? o.x + o.width / 2 : o.align === 'right' ? o.x + o.width : o.x;
    drawTrackedLine(ctx, line, ax, baselineY, style.tracking, fit.fontSize, o.align);
  });
  ctx.restore();
  return { height, fontSize: fit.fontSize, lines: fit.lines };
}
