import { alpha, readableInk } from './color.js';
import { drawChip } from './decor.js';
import { drawTextBlock, drawTrackedLine, fitText, hasRtlScript, styleFont } from './text.js';
import { familyFor } from './typography.js';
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
  /** Absolute headline size, in card units. The composition sets this so every
   * theme on it starts from the same rung of the ladder, instead of each theme's
   * own base size deciding how loud the headline is. */
  headlinePx?: number;
  showBadge?: boolean;
  showSubhead?: boolean;
  headlineFill?: string;
  subheadFill?: string;
  badgeStyle?: { bg: string; ink: string };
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
let copySink: ((result: CopyResult) => void) | null = null;

/** Test/measurement hook: report each copy block as it is drawn. */
export function beginCopyAudit(sink: (result: CopyResult) => void): void {
  copySink = sink;
}

export function endCopyAudit(): void {
  copySink = null;
}

export function drawCopy(scene: Scene, rect: CopyRect, opts: CopyOptions = {}): CopyResult {
  const { ctx, theme } = scene;
  // A screen may carry no copy at all: an unwritten screen is not a failed one,
  // and it must draw its badge and device rather than crash the whole export.
  const copy = { ...scene.copy, headline: scene.copy.headline ?? '' };
  const requested = opts.align ?? 'left';
  // A right-to-left locale hangs its copy on the other edge.
  const align = scene.rtl ? (requested === 'left' ? 'right' : requested === 'right' ? 'left' : 'center') : requested;
  const anchor = opts.anchor ?? 'top';
  const typo = theme.typography;
  // Two scales: the block's, which sets the badge and the subhead, and the
  // headline's own. An absolute headline size must not grow the badge with it.
  const scale = (typo.scale ?? 1) * (opts.headlineScale ?? 1);
  const headScale = opts.headlinePx ? opts.headlinePx / Math.max(1, typo.headline.size) : scale;
  const gap = opts.gap ?? scene.W * 0.028;
  const headlineFill = opts.headlineFill ?? theme.palette.ink;
  const subheadFill = opts.subheadFill ?? theme.palette.inkMuted;

  ctx.save();
  ctx.textBaseline = 'top';

  const subStyle = { ...typo.subhead, font: { ...typo.subhead.font, family: familyFor(typo.subhead, copy.subhead ?? '') } };
  const subFit =
    opts.showSubhead !== false && copy.subhead ? fitText(ctx, copy.subhead, subStyle, rect.w, 3, { scale }) : null;
  const subHeight = subFit ? subFit.lines.length * subFit.fontSize * subStyle.lineHeight : 0;

  const badgeText = opts.showBadge === false ? '' : copy.badge ?? '';
  const badgeSize = typo.badge.size * scale;
  const badgeH = badgeText ? badgeSize * 2.04 : 0;

  const reserved = (badgeText ? badgeH + gap * 0.6 : 0) + (subFit ? subHeight + gap * 0.7 : 0);
  const headlineSpace = Math.max(rect.h * 0.4, rect.h - reserved);

  const headStyle = { ...typo.headline, font: { ...typo.headline.font, family: familyFor(typo.headline, copy.headline) } };
  // A long caption may take a fourth line rather than lose its last words: at
  // shelf size the fit comes up short on three, and the cut is invisible at
  // 1320 px and fatal at 230 px.
  const headlineWords = copy.headline.trim().split(/\s+/).filter(Boolean).length;
  // The line budget follows the copy, not the theme: an eleven-word headline in
  // an uppercase face needs a fifth line at shelf size, and cutting it is worse
  // than a taller block.
  const maxLines = opts.maxHeadlineLines ?? (headlineWords >= 10 ? 5 : headlineWords >= 7 ? 4 : 3);
  const headFit = fitText(ctx, copy.headline, headStyle, rect.w, maxLines, { scale: headScale });
  let headSize = headFit.fontSize;
  const naturalHeight = headFit.lines.length * headSize * headStyle.lineHeight;
  if (naturalHeight < headlineSpace * 0.62) {
    const grow = Math.min(1.35, Math.sqrt((headlineSpace * 0.78) / Math.max(1, naturalHeight)));
    const grown = headFit.fontSize * grow;
    // Growing the type is only allowed while the headline still fits its line
    // budget. Past that the last line gets an ellipsis, and a store headline cut
    // with "..." is a broken headline, not a tight one.
    const check = fitText(ctx, copy.headline, headStyle, rect.w, maxLines, { scale: headScale * (grown / headFit.fontSize) });
    headSize = check.lines.length <= maxLines && check.fontSize >= grown * 0.98 ? grown : headFit.fontSize;
  }
  // Never let the block spill past the rect a layout gave us: layouts place the
  // device right after this space.
  const allowed = rect.h - reserved;
  if (headFit.lines.length * headSize * headStyle.lineHeight > allowed) {
    headSize = Math.max(26 * headScale, allowed / (headFit.lines.length * headStyle.lineHeight));
  }

  // Whatever size the block ends up at, it is the size at which the words fit
  // the width in the line budget. Without this last fit the block draws at a
  // size chosen for a taller rect and cuts the last line at shelf size.
  const finalFit = fitText(ctx, copy.headline, headStyle, rect.w, maxLines, {
    scale: headScale * (headSize / Math.max(1, headFit.fontSize)),
  });
  headSize = Math.min(headSize, finalFit.fontSize);

  const blockHeight =
    (badgeText ? badgeH + gap * 0.6 : 0) + headSize * headStyle.lineHeight * headFit.lines.length + (subFit ? gap * 0.7 + subHeight : 0);
  let y = anchor === 'bottom' ? rect.y + rect.h - blockHeight : rect.y;
  // The height the caller gets is the height actually drawn: the estimate above
  // is computed from the fit's line count, and a final fit can wrap to one line
  // more. A layout places its device off this number, so a short report is a
  // device on top of the last line.
  const blockStart = y;

  if (badgeText) {
    // The badge is small type at shelf size. A tint of the accent behind accent
    // ink vanished on themes where the two are close, so the chip is solid and
    // its ink is chosen for contrast against it.
    const chip =
      opts.badgeStyle ?? {
        bg: theme.palette.accent,
        ink: readableInk(theme.palette.accent, '#ffffff', '#0a0a0f'),
      };
    const badgeFamily = familyFor(typo.badge, badgeText);
    ctx.font = `700 ${badgeSize}px "${badgeFamily}", sans-serif`;
    const w = ctx.measureText(badgeText).width + badgeSize * 1.7;
    const x = align === 'center' ? rect.x + (rect.w - w) / 2 : align === 'right' ? rect.x + rect.w - w : rect.x;
    drawChip(ctx, badgeText, x, y, {
      bg: chip.bg,
      ink: chip.ink,
      size: badgeSize,
      font: `700 ${badgeSize}px "${badgeFamily}", sans-serif`,
    });
    y += badgeH + gap * 0.6;
  }

  const head = drawTextBlock(ctx, copy.headline, headStyle, {
    x: rect.x,
    y,
    width: rect.w,
    align: align === 'right' ? 'right' : align,
    maxLines,
    maxSize: headSize,
    // A headline may shrink to fit its box, but it may never be cut: at shelf
    // size the fit can still come up short, and an ellipsis there is the
    // headline losing its words where the install decision is made.
    minSize: Math.max(12 * headScale, headSize * 0.55),
    fill: headlineFill,
  });
  y += head.height;

  if (subFit) {
    y += gap * 0.7;
    const sub = drawTextBlock(ctx, copy.subhead ?? '', subStyle, {
      x: rect.x,
      y,
      width: rect.w,
      align: align === 'right' ? 'right' : align,
      maxLines: 3,
      maxSize: subFit.fontSize,
      minSize: subFit.fontSize,
      fill: subheadFill,
    });
    y += sub.height;
  }

  ctx.restore();
  const result = { height: Math.max(blockHeight, y - blockStart), headlineSize: head.fontSize, lines: head.lines };
  copySink?.(result);
  return result;
}

/** A kicker line in the badge typeface, used by editorial layouts. */
export function drawKicker(
  scene: Scene,
  text: string,
  x: number,
  y: number,
  opts: { color?: string; size?: number; align?: 'left' | 'center' | 'right'; tracking?: number } = {},
): number {
  const { ctx, theme } = scene;
  const style = { ...theme.typography.badge, font: { ...theme.typography.badge.font, family: familyFor(theme.typography.badge, text) } };
  const size = (opts.size ?? style.size) * (theme.typography.scale ?? 1);
  const tracking = opts.tracking ?? 0.18;
  ctx.save();
  ctx.font = styleFont({ ...style, uppercase: true }, size);
  ctx.fillStyle = opts.color ?? theme.palette.accent;
  ctx.textBaseline = 'middle';
  // Same rule as every other run: Arabic goes down as one shaped run, because
  // painting it a character at a time drops every join. Tracking is dropped for
  // it rather than breaking the joins.
  const shaped = hasRtlScript(text);
  const label = shaped ? text : text.toUpperCase();
  const width = shaped
    ? ctx.measureText(label).width
    : ctx.measureText(label).width + tracking * size * label.length;
  drawTrackedLine(ctx, label, x, y, shaped ? 0 : tracking, size, opts.align ?? 'left');
  ctx.restore();
  return width;
}

export function hairline(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, color: string, width = 2): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}
