import { alpha, darken, lighten, mix } from './color.js';
import { fillRoundRect, roundRectPath, strokeRoundRect } from './shapes.js';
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

function coverRect(imgW: number, imgH: number, boxW: number, boxH: number, zoom: number, offsetY: number): FrameRect {
  const scale = Math.max(boxW / imgW, boxH / imgH) * zoom;
  const w = imgW * scale;
  const h = imgH * scale;
  return { x: (boxW - w) / 2, y: (boxH - h) / 2 + offsetY * boxH, w, h };
}

/**
 * Draw a device with the screenshot inside it. The shell, bezel, island and
 * buttons are procedural, so frames stay crisp at every export size and no
 * vendor artwork is redistributed.
 */
export function drawDevice(ctx: Ctx, o: DrawDeviceOptions): void {
  const { rect, device, frame } = o;
  if (auditSink) {
    const rad = (Math.abs(frame.tilt ?? 0) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const bw = rect.w * cos + rect.h * sin;
    const bh = rect.w * sin + rect.h * cos;
    auditSink({ x: rect.x + (rect.w - bw) / 2, y: rect.y + (rect.h - bh) / 2, w: bw, h: bh, tilt: frame.tilt ?? 0 });
  }
  const showFrame = o.showFrame !== false;
  const radius = rect.w * device.radius;
  const bezel = showFrame ? rect.w * device.bezel : 0;

  ctx.save();
  ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2);
  if (frame.tilt) ctx.rotate((frame.tilt * Math.PI) / 180);
  ctx.translate(-rect.w / 2, -rect.h / 2);

  if (frame.shadow !== 'none') {
    ctx.save();
    const strength = (o.shadow ?? 1) * (frame.shadow === 'hard' ? 1.4 : 1);
    ctx.shadowColor = frame.shadow === 'glow' ? alpha(frame.rim, 0.55) : `rgba(0,0,0,${0.42 * strength})`;
    ctx.shadowBlur = frame.shadow === 'hard' ? rect.w * 0.012 : rect.w * 0.09 * strength;
    ctx.shadowOffsetY = frame.shadow === 'hard' ? rect.w * 0.02 : rect.w * 0.045 * strength;
    fillRoundRect(ctx, 0, 0, rect.w, rect.h, radius, frame.body);
    ctx.restore();
  }

  if (showFrame) {
    const bodyGrad = ctx.createLinearGradient(0, 0, rect.w, rect.h);
    bodyGrad.addColorStop(0, lighten(frame.body, 0.22));
    bodyGrad.addColorStop(0.28, frame.body);
    bodyGrad.addColorStop(0.62, darken(frame.body, 0.12));
    bodyGrad.addColorStop(1, mix(frame.body, frame.rim, 0.35));
    fillRoundRect(ctx, 0, 0, rect.w, rect.h, radius, bodyGrad);
    strokeRoundRect(ctx, 0.5, 0.5, rect.w - 1, rect.h - 1, radius, alpha(frame.rim, 0.75), Math.max(1, rect.w * 0.0035));

    if (device.buttons) {
      // Hardware bumps drawn inside the silhouette: at export scale a button
      // poking outside the shell reads as a stray black tab.
      const bw = rect.w * 0.006;
      const tone = mix(frame.body, frame.rim, 0.18);
      fillRoundRect(ctx, 0, rect.h * 0.2, bw * 1.4, rect.h * 0.05, bw * 0.7, tone);
      fillRoundRect(ctx, 0, rect.h * 0.275, bw * 1.4, rect.h * 0.075, bw * 0.7, tone);
      fillRoundRect(ctx, rect.w - bw * 1.4, rect.h * 0.24, bw * 1.4, rect.h * 0.1, bw * 0.7, tone);
    }
  }

  const sx = bezel;
  const sy = bezel;
  const sw = rect.w - bezel * 2;
  const sh = rect.h - bezel * 2;
  const sr = showFrame ? Math.max(0, radius - bezel * 0.85) : 0;

  ctx.save();
  roundRectPath(ctx, sx, sy, sw, sh, sr);
  ctx.clip();
  ctx.fillStyle = '#05060a';
  ctx.fillRect(sx, sy, sw, sh);

  if (o.image) {
    const img = o.image as { width: number; height: number };
    const zoom = o.media?.zoom ?? 1;
    const offsetY = o.media?.offsetY ?? 0;
    const fit = o.media?.fit ?? 'cover';
    if (fit === 'contain') {
      const scale = Math.min(sw / img.width, sh / img.height) * zoom;
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(o.image, sx + (sw - w) / 2, sy + (sh - h) / 2 + offsetY * sh, w, h);
    } else {
      const r = coverRect(img.width, img.height, sw, sh, zoom, offsetY);
      ctx.drawImage(o.image, sx + r.x, sy + r.y, r.w, r.h);
    }
  } else {
    const g = ctx.createLinearGradient(sx, sy, sx + sw, sy + sh);
    g.addColorStop(0, '#161a24');
    g.addColorStop(1, '#242a3a');
    ctx.fillStyle = g;
    ctx.fillRect(sx, sy, sw, sh);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = Math.max(2, sw * 0.012);
    const gx = sx + sw / 2;
    const gy = sy + sh / 2;
    const gs = sw * 0.13;
    roundRectPath(ctx, gx - gs, gy - gs, gs * 2, gs * 2, gs * 0.42);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(gx - gs * 0.45, gy + gs * 0.35);
    ctx.lineTo(gx - gs * 0.1, gy - gs * 0.1);
    ctx.lineTo(gx + gs * 0.15, gy + gs * 0.15);
    ctx.lineTo(gx + gs * 0.45, gy - gs * 0.3);
    ctx.stroke();
  }

  if (o.tint) {
    ctx.fillStyle = alpha('#000000', o.tint);
    ctx.fillRect(sx, sy, sw, sh);
  }

  if (device.island === 'dynamic') {
    const iw = sw * 0.29;
    const ih = iw * 0.3;
    fillRoundRect(ctx, sx + (sw - iw) / 2, sy + sh * 0.012, iw, ih, ih / 2, '#04050a');
  } else if (device.island === 'punch') {
    const r = sw * 0.026;
    ctx.fillStyle = '#04050a';
    ctx.beginPath();
    ctx.arc(sx + sw / 2, sy + sh * 0.018 + r, r, 0, Math.PI * 2);
    ctx.fill();
  }

  if (frame.litEdge && showFrame) {
    strokeRoundRect(ctx, sx + 1, sy + 1, sw - 2, sh - 2, sr, 'rgba(255,255,255,0.14)', Math.max(1, rect.w * 0.0025));
  }
  ctx.restore();
  ctx.restore();
}

/** Geometry helper: fit a device shell of a given screen aspect into a box. */
export function deviceBox(
  aspect: number,
  box: FrameRect,
  opts: { bezelRatio?: number; align?: 'center' | 'top' | 'bottom'; scale?: number; tilt?: number } = {},
): FrameRect {
  const bezel = opts.bezelRatio ?? 0.025;
  const scale = opts.scale ?? 1;
  const shellAspect = aspect * (1 - bezel * 2);
  const rad = (Math.abs(opts.tilt ?? 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  // The shell rotates about its own centre, so a tilted device occupies a wider
  // and taller box than its rect. Fit that box, or the corners leave the canvas.
  const perWidth = cos + sin / shellAspect;
  const perHeight = sin + cos / shellAspect;
  const w = Math.min(box.w / perWidth, box.h / perHeight) * scale;
  const h = w / shellAspect;
  const bboxW = w * perWidth;
  const bboxH = w * perHeight;
  const cx = box.x + box.w / 2;
  const cy =
    opts.align === 'top' ? box.y + bboxH / 2 : opts.align === 'bottom' ? box.y + box.h - bboxH / 2 : box.y + box.h / 2;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

let auditSink: ((box: FrameRect & { tilt: number }) => void) | null = null;

/** Test hook: report every device shell's tilted bounding box as it is drawn.
 * Used by the layout containment audit, never in normal rendering. */
export function beginDeviceAudit(sink: (box: FrameRect & { tilt: number }) => void): void {
  auditSink = sink;
}

export function endDeviceAudit(): void {
  auditSink = null;
}
