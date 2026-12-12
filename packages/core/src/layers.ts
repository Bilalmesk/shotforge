/**
 * Composed scenes: the free-form painter.
 *
 * A screen with `layers` skips the preset layouts and paints these instead, in
 * order. Every layer is one element an agent can place, size, rotate, fade and
 * order, which is what lets an MCP client build something no named layout can.
 *
 * Geometry is fractions of the canvas, so the same spec is correct at every
 * store size. Text sizes are px at the 1320px reference width and scale with
 * the canvas, exactly like the theme type.
 */
import { alpha } from './color.js';
import { drawChip } from './decor.js';
import { deviceBox, drawDevice } from './frames.js';
import { DEVICES } from './specs.js';
import { fillRoundRect, strokeRoundRect } from './shapes.js';
import { fitText, styleFont } from './text.js';
import { familyFor } from './typography.js';
import type { Ctx, Layer, Scene } from './types.js';

type Box = { x: number; y: number; w: number; h: number };

/** Resolve a layer's box in device pixels. */
function layerBox(scene: Scene, layer: Layer): Box {
  const { W, H } = scene;
  const w = layer.w == null ? 0 : layer.w * W;
  const h = layer.h == null ? (layer.kind === 'line' ? 0 : w) : layer.h * H;
  const x = layer.anchor === 'center' ? layer.x * W - w / 2 : layer.x * W;
  const y = layer.anchor === 'center' ? layer.y * H - h / 2 : layer.y * H;
  return { x, y, w, h };
}

function paintText(scene: Scene, layer: Layer, box: Box): void {
  const { ctx, u, theme } = scene;
  const text = layer.text ?? '';
  const base = layer.font ?? { family: theme.typography.headline.font.family };
  const font = { ...base, family: familyFor({ ...theme.typography.headline, font: { family: base.family, weight: (base.weight ?? 400) as 400 } }, text) };
  const size = (font.size ?? 64) * u;
  const style = {
    font: { family: font.family, weight: (font.weight ?? 400) as 400 | 500 | 600 | 700 | 800, italic: font.italic },
    size,
    lineHeight: font.lineHeight ?? 1.08,
    tracking: font.tracking ?? 0,
    uppercase: font.uppercase,
  };
  if (!text) return;
  const width = box.w || scene.W - box.x;
  const fit = fitText(ctx, text, style, width, 24, {});
  ctx.font = styleFont(style, fit.fontSize);
  ctx.fillStyle = layer.fill ?? theme.palette.ink;
  ctx.textBaseline = 'top';
  ctx.textAlign = layer.anchor === 'center' ? 'center' : 'left';
  const lines = fit.lines;
  const lineH = fit.fontSize * (font.lineHeight ?? 1.08);
  let y = box.y;
  for (const line of lines) {
    ctx.fillText(line, layer.anchor === 'center' ? box.x + width / 2 : box.x, y);
    y += lineH;
  }
}

function paintImage(scene: Scene, layer: Layer, box: Box): void {
  const { ctx } = scene;
  const img = layer.src ? scene.images?.[layer.src] : scene.image;
  if (!img) {
    ctx.save();
    ctx.fillStyle = alpha(scene.theme.palette.ink, 0.08);
    fillRoundRect(ctx, box.x, box.y, box.w, box.h, Math.min(box.w, box.h) * (layer.radius ?? 0.06), scene.theme.palette.surface);
    ctx.restore();
    return;
  }
  const scale =
    layer.fit === 'contain'
      ? Math.min(box.w / img.width, box.h / img.height)
      : Math.max(box.w / img.width, box.h / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.save();
  const r = Math.min(box.w, box.h) * (layer.radius ?? 0);
  if (r > 0) {
    fillRoundRect(ctx, box.x, box.y, box.w, box.h, r, scene.theme.palette.surface);
    ctx.beginPath();
    ctx.rect(box.x, box.y, box.w, box.h);
    ctx.clip();
  } else {
    ctx.beginPath();
    ctx.rect(box.x, box.y, box.w, box.h);
    ctx.clip();
  }
  ctx.drawImage(img, box.x + (box.w - dw) / 2, box.y + (box.h - dh) / 2, dw, dh);
  ctx.restore();
}

function paintLayer(scene: Scene, layer: Layer): void {
  const { ctx, theme } = scene;
  const box = layerBox(scene, layer);
  ctx.save();
  ctx.globalAlpha = layer.opacity ?? 1;
  if (layer.rotation) {
    ctx.translate(box.x + box.w / 2, box.y + box.h / 2);
    ctx.rotate((layer.rotation * Math.PI) / 180);
    ctx.translate(-(box.x + box.w / 2), -(box.y + box.h / 2));
  }
  if (layer.shadow) {
    ctx.shadowColor = `rgba(0,0,0,${0.35 * layer.shadow})`;
    ctx.shadowBlur = box.w * 0.08 * layer.shadow;
    ctx.shadowOffsetY = box.w * 0.03 * layer.shadow;
  }

  switch (layer.kind) {
    case 'text':
      paintText(scene, layer, box);
      break;
    case 'chip': {
      const size = (layer.font?.size ?? 28) * scene.u;
      drawChip(ctx, layer.text ?? '', box.x, box.y, {
        bg: layer.fill ?? theme.palette.accent,
        ink: layer.stroke?.color ?? theme.palette.bg,
        size,
        font: `${layer.font?.weight ?? 700} ${size}px "${layer.font?.family ?? theme.typography.badge.font.family}", sans-serif`,
      });
      break;
    }
    case 'rect':
      fillRoundRect(ctx, box.x, box.y, box.w, box.h, Math.min(box.w, box.h) * (layer.radius ?? 0.04), layer.fill ?? theme.palette.surface);
      if (layer.stroke) {
        strokeRoundRect(ctx, box.x, box.y, box.w, box.h, Math.min(box.w, box.h) * (layer.radius ?? 0.04), layer.stroke.color, layer.stroke.width * scene.u);
      }
      break;
    case 'ellipse':
      ctx.beginPath();
      ctx.ellipse(box.x + box.w / 2, box.y + box.h / 2, box.w / 2, box.h / 2, 0, 0, Math.PI * 2);
      ctx.fillStyle = layer.fill ?? theme.palette.accent;
      ctx.fill();
      if (layer.stroke) {
        ctx.strokeStyle = layer.stroke.color;
        ctx.lineWidth = layer.stroke.width * scene.u;
        ctx.stroke();
      }
      break;
    case 'line':
      ctx.beginPath();
      ctx.moveTo(box.x, box.y);
      ctx.lineTo(box.x + box.w, box.y);
      ctx.strokeStyle = layer.fill ?? alpha(theme.palette.ink, 0.3);
      ctx.lineWidth = (layer.stroke?.width ?? 2) * scene.u;
      ctx.stroke();
      break;
    case 'image':
      paintImage(scene, layer, box);
      break;
    case 'device': {
      const deviceKey = layer.device ?? scene.project.device;
      const spec = DEVICES[deviceKey] ?? scene.device;
      const tilt = layer.tilt ?? 0;
      const rect = deviceBox(spec.aspect, box, { bezelRatio: spec.bezel, tilt, align: 'center' });
      drawDevice(ctx, {
        rect,
        device: spec,
        frame: { ...theme.frame, ...(layer.frame ?? {}), tilt },
        image: layer.src ? scene.images?.[layer.src] : scene.image,
        media: layer.media ?? scene.screen.media,
        showFrame: layer.frame?.shadow === undefined ? scene.project.settings.showFrame : true,
        tint: layer.media?.tint ?? scene.screen.media?.tint,
        shadow: layer.shadow,
      });
      break;
    }
  }
  ctx.restore();
}

/** Paint a composed scene. Layers paint in z order, then array order. */
export function paintLayers(scene: Scene): void {
  const layers = scene.screen.layers ?? [];
  const ordered = layers
    .map((layer, i) => ({ layer, i }))
    .sort((a, b) => (a.layer.z ?? 0) - (b.layer.z ?? 0) || a.i - b.i);
  for (const { layer } of ordered) {
    if ((layer.opacity ?? 1) <= 0) continue;
    paintLayer(scene, layer);
  }
}

export function isComposed(screen: { layers?: Layer[] }): boolean {
  return Boolean(screen.layers && screen.layers.length);
}

export function layerSummary(layers: Layer[] | undefined): { count: number; kinds: Record<string, number> } {
  const kinds: Record<string, number> = {};
  for (const layer of layers ?? []) kinds[layer.kind] = (kinds[layer.kind] ?? 0) + 1;
  return { count: layers?.length ?? 0, kinds };
}

export type { Ctx };
