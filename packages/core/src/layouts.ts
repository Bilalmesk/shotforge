import { alpha, darken, lighten, luminance, mix, readableInk } from './color.js';
import { drawCopy, drawKicker, hairline } from './copyblock.js';
import { drawChip, paintDecor } from './decor.js';
import { familyFor } from './typography.js';
import { deviceBox, drawDevice } from './frames.js';
import { fillRoundRect, roundRectPath, slantedBandPath, strokeRoundRect } from './shapes.js';
import { styleFont } from './text.js';
import type { Ctx, FrameStyle, LayoutId, Scene } from './types.js';

type LayoutFn = (scene: Scene) => void;

/** The one margin every layout composes on: copy and device share it. */
const pad = (scene: Scene): number => scene.W * 0.066;

type Box = { x: number; y: number; w: number; h: number };

/** Mirror an x position for right-to-left locales, so a side-anchored
 * composition keeps its shape instead of crowding the text. */
const mirrorX = (scene: Scene, x: number, w: number): number => (scene.rtl ? scene.W - x - w : x);

/** The canvas minus its margin. Nothing a layout draws should leave it. */
function contentBox(scene: Scene): Box {
  const m = pad(scene);
  return { x: m, y: m, w: scene.W - m * 2, h: scene.H - m * 2 };
}

function drawImageCover(ctx: Ctx, img: any, x: number, y: number, w: number, h: number, zoom = 1): void {
  if (!img) return;
  const scale = Math.max(w / img.width, h / img.height) * zoom;
  const dw = img.width * scale;
  const dh = img.height * scale;
  // Clip: a cover crop is bigger than its box and would otherwise bleed.
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  ctx.restore();
}

function drawImageCrop(ctx: Ctx, img: any, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number): void {
  if (!img) return;
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function copyAlign(scene: Scene): 'left' | 'center' {
  const opt = scene.theme.options?.align;
  return opt === 'center' ? 'center' : 'left';
}

/**
 * Draw the device inside a box. Always fully contained: the shell is fitted
 * with its tilt taken into account, so no corner can leave the box.
 */
function placeDevice(
  scene: Scene,
  box: Box,
  opts: { scale?: number; align?: 'center' | 'top' | 'bottom'; tilt?: number; shadow?: number; frame?: Partial<FrameStyle> } = {},
): void {
  const over = scene.screen.device ?? {};
  const tilt = over.tilt ?? opts.tilt ?? scene.theme.frame.tilt ?? 0;
  const scale = (opts.scale ?? 1) * (over.scale ?? 1);
  const rect = deviceBox(scene.device.aspect, box, { bezelRatio: scene.device.bezel, align: opts.align, scale, tilt });
  // Per-screen nudges and the opt-in crop: explicit authoring choices. The
  // layouts themselves never move a device off the margin.
  rect.x += (over.x ?? 0) * scene.W;
  rect.y += (over.y ?? 0) * scene.H;
  if (over.crop) rect.y += Math.max(0, Math.min(1, over.crop)) * rect.h;
  const frameOverride: Partial<FrameStyle> =
    over.frame === 'none'
      ? { shadow: 'none' }
      : over.frame === 'flat'
        ? { shadow: 'none', rim: scene.theme.frame.body }
        : {};
  drawDevice(scene.ctx, {
    rect,
    device: scene.device,
    frame: { ...scene.theme.frame, ...frameOverride, ...(opts.frame ?? {}), tilt },
    image: scene.image,
    media: scene.screen.media,
    showFrame: over.showFrame ?? (over.frame === 'none' ? false : scene.project.settings.showFrame),
    tint: scene.screen.media?.tint,
    shadow: opts.shadow,
  });
}

function paintNumber(scene: Scene): void {
  if (!scene.project.settings.numbering) return;
  const { ctx, W, H, u, theme } = scene;
  ctx.save();
  ctx.font = styleFont({ ...theme.typography.badge, uppercase: false }, 30 * u);
  ctx.fillStyle = alpha(theme.palette.ink, 0.45);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`${scene.index + 1} / ${scene.total}`, W - pad(scene), H - 56 * u);
  ctx.restore();
}

/** 1. Copy block up top, device rising from the bottom edge. */
const heroTop: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene);
  const copy = drawCopy(scene, { x: P, y: H * 0.07, w: W - P * 2, h: H * 0.26 }, { align: copyAlign(scene) });
  const C = contentBox(scene);
  // The device starts a fixed gap under the copy that is actually there, not at
  // a fixed fraction of the canvas: a two-line headline used to leave a sixth of
  // the poster empty between the words and the phone.
  const copyBottom = H * 0.07 + copy.height;
  const top = Math.max(H * 0.20, Math.min(H * 0.46, copyBottom + H * 0.055));
  const bottom = Math.min(C.y + C.h, H * 0.955);
  // The phone stands on the frame instead of floating in it: a cast shadow on
  // the floor under it, and a hairline ground line so the eye has a surface to
  // read the shadow against.
  const ground = bottom;
  const shadow = ctx.createRadialGradient(W / 2, ground, 0, W / 2, ground, W * 0.40);
  shadow.addColorStop(0, alpha('#000000', 0.38));
  shadow.addColorStop(1, alpha('#000000', 0));
  ctx.save();
  ctx.translate(0, ground);
  ctx.scale(1, 0.13);
  ctx.fillStyle = shadow;
  ctx.fillRect(-W, -W * 0.4, W * 3, W * 0.8);
  ctx.restore();
  placeDevice(scene, { x: C.x, y: top, w: C.w, h: bottom - top });
  ctx.strokeStyle = alpha(mix(theme.palette.bg, '#FFFFFF', 0.4), 0.22);
  ctx.lineWidth = Math.max(1, W * 0.0014);
  ctx.beginPath();
  ctx.moveTo(C.x, ground + H * 0.004);
  ctx.lineTo(C.x + C.w, ground + H * 0.004);
  ctx.stroke();
  if (theme.options?.floorGlow !== false) {
    // The glow is the background's own hue lifted a step, not a second colour:
    // mixing the accent in here put a magenta pool under a purple field, which
    // reads as a different brand.
    const glow = mix(theme.palette.bg, '#FFFFFF', 0.12);
    const g = ctx.createRadialGradient(W / 2, top + (bottom - top) * 0.12, 0, W / 2, top + (bottom - top) * 0.12, W * 0.62);
    g.addColorStop(0, alpha(glow, 0.30));
    g.addColorStop(1, alpha(glow, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, H * 0.26, W, H * 0.36);
  }
  void u;
};

/** 2. Device cropped by the top edge, copy sitting on a solid band below. */
const heroBottom: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene);
  const C = contentBox(scene);
  placeDevice(scene, { x: C.x, y: C.y, w: C.w, h: H * 0.6 - C.y - H * 0.02 }, { align: 'bottom' });
  const bandY = H * 0.6;
  const radius = 72 * u;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.18)';
  ctx.shadowBlur = 60 * u;
  ctx.shadowOffsetY = -18 * u;
  fillRoundRect(ctx, -radius, bandY, W + radius * 2, H - bandY + radius, radius, theme.palette.surface);
  ctx.restore();
  drawCopy(
    scene,
    { x: P, y: bandY + 76 * u, w: W - P * 2, h: H - bandY - 150 * u },
    { align: copyAlign(scene), headlineFill: theme.palette.surfaceInk, subheadFill: alpha(theme.palette.surfaceInk, 0.7), badgeStyle: { bg: alpha(theme.palette.accent, 0.16), ink: theme.palette.accent } },
  );
};

/** 3. Angled colour field, device tilted into the lower right. */
const splitDiagonal: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene);
  // A shallow slant read as a clipping bug; a steep one reads as a choice.
  const skew = W * 0.34;
  const bandY = H * 0.58;
  const g = ctx.createLinearGradient(0, bandY, W, H);
  g.addColorStop(0, theme.palette.accent);
  g.addColorStop(1, mix(theme.palette.accent, theme.palette.accentAlt, 0.75));
  ctx.save();
  slantedBandPath(ctx, -skew, bandY, W + skew * 2, H - bandY + skew, skew);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();

  const inkOnBand = readableInk(theme.palette.accent, '#ffffff', '#0a0a0f');
  drawCopy(scene, { x: P, y: H * 0.055, w: W - P * 2, h: H * 0.2 }, { align: copyAlign(scene) });
  const C = contentBox(scene);
  placeDevice(scene, { x: C.x + W * 0.14, y: H * 0.38, w: C.w - W * 0.28, h: C.y + C.h - H * 0.4 }, { tilt: -3 });
  void inkOnBand;
  void u;
};

/** 4. Poster: oversized type over a colour panel the device rises out of. */
const posterType: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene);
  paintStageField(scene, { core: { x: 0.5, y: 0.94 }, reach: 1.3, power: 0.85 });
  const copy = drawCopy(
    scene,
    { x: P, y: H * STAGE_LADDER.copyTop, w: W - P * 2, h: H * STAGE_LADDER.copyBox },
    { align: copyAlign(scene), maxHeadlineLines: 4, headlinePx: STAGE_LADDER.headlinePx * 1.1 },
  );

  const panelY = Math.max(H * 0.5, H * STAGE_LADDER.copyTop + copy.height + H * STAGE_LADDER.gap);
  const g = ctx.createLinearGradient(0, panelY, W, H);
  g.addColorStop(0, theme.palette.accent);
  g.addColorStop(1, mix(theme.palette.accent, theme.palette.accentAlt, 0.85));
  ctx.save();
  roundRectPath(ctx, -40 * u, panelY, W + 80 * u, H - panelY + 80 * u, 64 * u);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();

  // A soft light inside the panel so the device edge reads.
  const halo = ctx.createRadialGradient(W / 2, panelY + H * 0.1, 0, W / 2, panelY + H * 0.1, W * 0.6);
  halo.addColorStop(0, alpha('#ffffff', 0.22));
  halo.addColorStop(1, alpha('#ffffff', 0));
  ctx.fillStyle = halo;
  ctx.fillRect(0, panelY, W, H - panelY);

  const C = contentBox(scene);
  const devTop = Math.max(panelY + H * 0.02, H * 0.34);
  placeDevice(scene, { x: C.x + W * 0.12, y: devTop, w: C.w - W * 0.24, h: C.y + C.h + H * STAGE_LADDER.bleed - devTop }, { align: 'bottom', shadow: 0 });
};

/** 5. Device inside a floating card, cropped by the card edge. */
const cardsStack: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene);
  drawCopy(scene, { x: P, y: H * 0.055, w: W - P * 2, h: H * 0.2 }, { align: copyAlign(scene), maxHeadlineLines: 2, showBadge: false });

  const C = contentBox(scene);
  const card = { x: C.x, y: H * 0.29, w: C.w, h: C.y + C.h - H * 0.29 };
  ctx.save();
  ctx.shadowColor = alpha('#000000', 0.28);
  ctx.shadowBlur = 90 * u;
  ctx.shadowOffsetY = 34 * u;
  fillRoundRect(ctx, card.x, card.y, card.w, card.h, 64 * u, theme.palette.surface);
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, card.x, card.y, card.w, card.h, 64 * u);
  ctx.clip();
  const wash = ctx.createLinearGradient(card.x, card.y, card.x, card.y + card.h);
  wash.addColorStop(0, alpha(theme.palette.accent, 0.4));
  wash.addColorStop(0.55, alpha(theme.palette.accent, 0.04));
  ctx.fillStyle = wash;
  ctx.fillRect(card.x, card.y, card.w, card.h);
  placeDevice(
    scene,
    { x: card.x + card.w * 0.1, y: card.y + card.h * 0.08, w: card.w * 0.8, h: card.h * 0.84 },
    { frame: { shadow: 'soft' }, align: 'top' },
  );
  ctx.restore();

  if (scene.copy.badge) {
    const size = 32 * u;
    ctx.font = `700 ${size}px "${theme.typography.badge.font.family}", sans-serif`;
    const chipW = ctx.measureText(scene.copy.badge).width + size * 1.7;
    drawChip(ctx, scene.copy.badge, card.x + card.w - chipW - 34 * u, card.y + 34 * u, {
      bg: theme.palette.accent,
      ink: readableInk(theme.palette.accent),
      size,
      font: `700 ${size}px "${theme.typography.badge.font.family}", sans-serif`,
    });
  }
};

/** 6. Device ringed by orbit lines, copy centred above. */
const orbital: LayoutFn = (scene) => {
  const { W, H } = scene;
  const P = pad(scene);
  drawCopy(scene, { x: P, y: H * 0.055, w: W - P * 2, h: H * 0.18 }, { align: 'center', maxHeadlineLines: 2, headlineScale: 1.06 });
  const C = contentBox(scene);
  placeDevice(scene, { x: C.x, y: H * 0.26, w: C.w, h: C.y + C.h - H * 0.26 });
};

/** 7. Editorial page: rules, kicker, serif headline, device running off the foot. */
const magazine: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene);
  const ruleY = H * 0.068;
  hairline(ctx, P, ruleY, W - P, ruleY, alpha(theme.palette.ink, 0.35), 2 * u);
  drawKicker(scene, scene.project.app.name, P, ruleY - 32 * u, { color: alpha(theme.palette.ink, 0.7), size: 24 });
  drawKicker(scene, `${scene.index + 1} / ${scene.total}`, W - P, ruleY - 32 * u, { color: alpha(theme.palette.ink, 0.45), size: 24, align: 'right' });

  drawCopy(scene, { x: P, y: H * 0.105, w: W - P * 2, h: H * 0.3 }, { align: 'left', maxHeadlineLines: 4, headlineScale: 1.16 });

  const captionY = H * 0.455;
  hairline(ctx, P, captionY, W - P, captionY, alpha(theme.palette.ink, 0.18), 1.5 * u);
  drawKicker(scene, `Fig. ${String(scene.index + 1).padStart(2, '0')} - ${scene.project.app.name}`, P, captionY + 26 * u, {
    color: alpha(theme.palette.ink, 0.55),
    size: 21,
  });
  drawKicker(scene, `${scene.project.screens.length} screens`, W - P, captionY + 26 * u, { color: alpha(theme.palette.ink, 0.4), size: 21, align: 'right' });

  const C = contentBox(scene);
  const magW = C.w * 0.94;
  placeDevice(scene, { x: mirrorX(scene, C.x + C.w * 0.06, magW), y: H * 0.47, w: magW, h: C.y + C.h - H * 0.47 });
};

/** 8. Four slices of the app in a mosaic, copy above. */
const gridTiles: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const C = contentBox(scene);
  const P = C.x;
  const gap = 24 * u;
  drawCopy(scene, { x: P, y: H * 0.05, w: W - P * 2, h: H * 0.2 }, { align: copyAlign(scene), maxHeadlineLines: 2 });

  const top = H * 0.27;
  const areaH = C.y + C.h - top;
  const tileW = (W - P * 2 - gap) / 2;
  const tileH = (areaH - gap) / 2;
  const img = scene.image;
  const labels = ['01', '02', '03', '04'];

  for (let i = 0; i < 4; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = P + col * (tileW + gap);
    const y = top + row * (tileH + gap);
    ctx.save();
    ctx.shadowColor = alpha('#000000', 0.18);
    ctx.shadowBlur = 40 * u;
    ctx.shadowOffsetY = 14 * u;
    fillRoundRect(ctx, x, y, tileW, tileH, 26 * u, theme.palette.surface);
    ctx.restore();
    ctx.save();
    roundRectPath(ctx, x, y, tileW, tileH, 26 * u);
    ctx.clip();
    if (img) {
      // Each tile shows a different vertical band of the app, so the four read
      // as four real parts of one product rather than random crops.
      const sw = img.width;
      const sh = Math.min(img.height, img.width * (tileH / tileW));
      const maxOffset = img.height - sh;
      const sy = Math.round((maxOffset * i) / 3);
      drawImageCrop(ctx, img, 0, sy, sw, sh, x, y, tileW, tileH);
    }
    ctx.restore();
    strokeRoundRect(ctx, x, y, tileW, tileH, 26 * u, alpha(theme.palette.ink, 0.12), 2 * u);
    const size = 20 * u;
    drawChip(ctx, labels[i] ?? '01', x + 16 * u, y + 16 * u, {
      bg: alpha(theme.palette.bg, 0.82),
      ink: theme.palette.ink,
      size,
      font: `700 ${size}px "${theme.typography.badge.font.family}", sans-serif`,
      padX: 12 * u,
      padY: 7 * u,
      radius: 8 * u,
    });
  }
};

/** 9. Duotoned screen above a solid ink panel carrying the copy. */
const duotoneStrip: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene);
  const imageBottom = H * 0.6;
  if (scene.image) {
    const img = scene.image;
    const sh = img.height * 0.66;
    drawImageCrop(ctx, img, 0, 0, img.width, sh, 0, 0, W, imageBottom);
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = alpha(theme.palette.accentAlt, 0.88);
    ctx.fillRect(0, 0, W, imageBottom);
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = alpha(theme.palette.accent, 0.5);
    ctx.fillRect(0, 0, W, imageBottom);
    ctx.restore();
    const fade = ctx.createLinearGradient(0, imageBottom - H * 0.16, 0, imageBottom);
    fade.addColorStop(0, alpha(theme.palette.bg, 0));
    fade.addColorStop(1, theme.palette.bg);
    ctx.fillStyle = fade;
    ctx.fillRect(0, imageBottom - H * 0.16, W, H * 0.16);
  }
  drawKicker(scene, scene.project.app.name, P, H * 0.055, { color: 'rgba(255,255,255,0.85)', size: 22 });
  drawCopy(scene, { x: P, y: H * 0.66, w: W - P * 2, h: H * 0.26 }, { align: copyAlign(scene), maxHeadlineLines: 3 });
  void u;
};

/** 10. Solid cards fanned behind one large tilted device. */
const tiltStack: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene);
  const C = contentBox(scene);
  // The fan lives inside the margin too: inset the box by the largest offset
  // the cards use, so a rotated card can never reach the edge.
  const inset = W * 0.045;
  const box = { x: C.x + inset, y: H * 0.33, w: C.w - inset * 2, h: C.y + C.h - H * 0.33 - inset };
  const rect = deviceBox(scene.device.aspect, box, { bezelRatio: scene.device.bezel, tilt: -6 });
  for (let i = 2; i >= 1; i--) {
    const cw = rect.w * (1 - i * 0.035);
    const ch = rect.h * (1 - i * 0.035);
    ctx.save();
    ctx.translate(rect.x + rect.w / 2 + i * inset * 0.32, rect.y + rect.h / 2 - i * inset * 0.34);
    ctx.rotate(((i * 6 - 2) * Math.PI) / 180);
    fillRoundRect(ctx, -cw / 2, -ch / 2, cw, ch, 46 * u, alpha(theme.palette.surface, i === 1 ? 0.95 : 0.6));
    strokeRoundRect(ctx, -cw / 2, -ch / 2, cw, ch, 46 * u, alpha(theme.palette.accent, 0.28), 2 * u);
    ctx.restore();
  }
  drawCopy(scene, { x: P, y: H * 0.05, w: W - P * 2, h: H * 0.2 }, { align: copyAlign(scene), maxHeadlineLines: 2 });
  placeDevice(scene, box, { tilt: -6 });
};

/** 11. Lit stage: one device, one beam, deep shadow. */
const spotlight: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene);
  const beam = ctx.createRadialGradient(W / 2, H * 0.12, 0, W / 2, H * 0.12, H * 0.72);
  beam.addColorStop(0, alpha(theme.palette.accent, 0.42));
  beam.addColorStop(0.55, alpha(theme.palette.accent, 0.1));
  beam.addColorStop(1, alpha(theme.palette.accent, 0));
  ctx.fillStyle = beam;
  ctx.fillRect(0, 0, W, H);

  drawCopy(scene, { x: P, y: H * 0.05, w: W - P * 2, h: H * 0.18 }, { align: 'center', maxHeadlineLines: 2, headlineScale: 1.04 });
  const C = contentBox(scene);
  placeDevice(scene, { x: C.x, y: H * 0.24, w: C.w, h: C.y + C.h - H * 0.24 });
  void u;
};

/** 12. Device above a ribbon carrying the copy. */
const ribbon: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene);
  const C = contentBox(scene);
  placeDevice(scene, { x: C.x, y: C.y, w: C.w, h: H * 0.6 - C.y - H * 0.02 }, { align: 'top' });

  const bandY = H * 0.6;
  const bandH = H * 0.3;
  const skew = W * 0.07;
  ctx.save();
  slantedBandPath(ctx, -skew, bandY, W + skew * 2, bandH, skew);
  const g = ctx.createLinearGradient(0, bandY, W, bandY + bandH);
  g.addColorStop(0, theme.palette.accent);
  g.addColorStop(1, theme.palette.accentAlt);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();

  const ink = readableInk(theme.palette.accent, '#ffffff', '#0b0b12');
  drawCopy(
    scene,
    { x: P, y: bandY + 58 * u, w: W - P * 2, h: bandH - 110 * u },
    {
      align: copyAlign(scene),
      headlineFill: ink,
      subheadFill: alpha(ink, 0.75),
      badgeStyle: { bg: alpha(ink, 0.18), ink },
      maxHeadlineLines: 2,
    },
  );
};

/** Landscape composition used for tablets: copy left, device right. */
export function paintLandscape(scene: Scene): void {
  const { ctx, W, H, u, theme } = scene;
  const leftW = W * 0.46;
  const P = H * 0.09;
  drawCopy(
    scene,
    { x: P, y: H * 0.16, w: leftW - P * 0.4, h: H * 0.62 },
    { align: 'left', maxHeadlineLines: 4, headlineScale: 0.92 },
  );
  const box = { x: leftW + W * 0.02, y: H * 0.06, w: W - leftW - P, h: H * 0.88 };
  drawDevice(ctx, {
    rect: deviceBox(scene.device.aspect, box, { bezelRatio: scene.device.bezel, align: 'center', scale: 1, tilt: -3 }),
    device: scene.device,
    frame: { ...theme.frame, tilt: -3 },
    image: scene.image,
    media: scene.screen.media,
    showFrame: scene.project.settings.showFrame,
    tint: scene.screen.media?.tint,
  });
  void u;
}

/** 1024x500 Play feature graphic: icon, name, tagline, device crop. */
export function paintFeatureGraphic(scene: Scene): void {
  const { ctx, W, H, u, theme } = scene;
  const P = 52 * u;
  const ink = theme.palette.ink;
  const iconSize = 96 * u;
  const icon = scene.project.app.icon;

  if (icon) {
    ctx.save();
    roundRectPath(ctx, P, P, iconSize, iconSize, iconSize * 0.24);
    ctx.clip();
    ctx.drawImage(icon, P, P, iconSize, iconSize);
    ctx.restore();
  } else {
    fillRoundRect(ctx, P, P, iconSize, iconSize, iconSize * 0.24, theme.palette.accent);
    ctx.save();
    ctx.font = styleFont({ ...theme.typography.headline, uppercase: true }, iconSize * 0.5);
    ctx.fillStyle = readableInk(theme.palette.accent);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(scene.project.app.name.slice(0, 1).toUpperCase(), P + iconSize / 2, P + iconSize / 2 + 2 * u);
    ctx.restore();
  }

  const textX = P + iconSize + 24 * u;
  const textW = W * 0.6 - textX;
  ctx.save();
  ctx.font = styleFont({ ...theme.typography.badge, uppercase: true }, 22 * u);
  ctx.fillStyle = alpha(ink, 0.62);
  ctx.textBaseline = 'top';
  ctx.fillText(scene.project.app.name.toUpperCase(), textX, P + 6 * u);
  ctx.restore();

  drawCopy(scene, { x: P, y: P + iconSize + 34 * u, w: textW, h: H - P * 2 - iconSize - 34 * u }, { align: 'left', maxHeadlineLines: 3, showBadge: false, headlineScale: 0.52 });

  const tagline = scene.project.app.tagline;
  if (tagline) {
    ctx.save();
    ctx.font = styleFont(theme.typography.subhead, 26 * u);
    ctx.fillStyle = alpha(ink, 0.72);
    ctx.textBaseline = 'top';
    ctx.fillText(tagline, P, H - P - 34 * u);
    ctx.restore();
  }

  const box = { x: W * 0.6, y: H * 0.08, w: W * 0.34, h: H * 0.84 };
  drawDevice(ctx, {
    rect: deviceBox(scene.device.aspect, box, { bezelRatio: scene.device.bezel, align: 'center', scale: 1, tilt: -8 }),
    device: scene.device,
    frame: { ...theme.frame, tilt: -8 },
    image: scene.image,
    media: scene.screen.media,
    showFrame: scene.project.settings.showFrame,
    tint: scene.screen.media?.tint,
  });
  void darken;
  void lighten;
}

/** 13. One oversized statistic beside the device. */
const bigNumber: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene);
  paintStageField(scene, { core: { x: 0.5, y: 0.9 }, reach: 1.2, power: 0.9 });
  const copy = drawCopy(
    scene,
    { x: P, y: H * STAGE_LADDER.copyTop, w: W - P * 2, h: H * STAGE_LADDER.copyBox },
    { align: 'left', maxHeadlineLines: 4, headlinePx: STAGE_LADDER.headlinePx },
  );
  const copyBottom = H * STAGE_LADDER.copyTop + copy.height;
  const C = contentBox(scene);
  const devX = W * 0.36;
  const devW = C.x + C.w - W * 0.36;
  const devTop = Math.max(copyBottom + H * STAGE_LADDER.gap, H * 0.24);
  placeDevice(scene, { x: mirrorX(scene, devX, devW), y: devTop, w: devW, h: C.y + C.h + H * STAGE_LADDER.bleed - devTop }, { align: 'bottom', tilt: -3, shadow: 0 });

  // The statistic belongs to the screen, not the theme: a layout must never
  // invent a number for someone's app. No stat in the copy, nothing drawn.
  const stat = (scene.copy.stat ?? '').trim();
  const label = (scene.copy.statLabel ?? '').trim();
  if (stat) {
    const gutter = W * 0.36 - P - 10 * u;
    const statX = scene.rtl ? W - P : P;
    const statStyle = { ...theme.typography.headline, uppercase: false, font: { ...theme.typography.headline.font, family: familyFor(theme.typography.headline, stat) } };
    let size = W * 0.22;
    ctx.save();
    for (let i = 0; i < 24 && size > 26 * u; i++) {
      ctx.font = styleFont(statStyle, size);
      if (ctx.measureText(stat).width <= gutter) break;
      size *= 0.92;
    }
    ctx.fillStyle = theme.palette.accent;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = scene.rtl ? 'right' : 'left';
    ctx.fillText(stat, statX, H * 0.9);
    if (label) {
      const labelStyle = { ...theme.typography.badge, uppercase: true, font: { ...theme.typography.badge.font, family: familyFor(theme.typography.badge, label) } };
      let labelSize = 24 * u;
      for (let i = 0; i < 16 && labelSize > 13 * u; i++) {
        ctx.font = styleFont(labelStyle, labelSize);
        if (ctx.measureText(label).width <= gutter) break;
        labelSize *= 0.93;
      }
      ctx.fillStyle = alpha(theme.palette.ink, 0.72);
      ctx.textAlign = scene.rtl ? 'right' : 'left';
      ctx.fillText(label.toUpperCase(), scene.rtl ? statX - 2 * u : P + 2 * u, H * 0.945);
    }
    ctx.restore();
  }
};

/** 14. Two devices, one behind the other. */
const doubleDevice: LayoutFn = (scene) => {
  const { ctx, W, H, theme } = scene;
  const P = pad(scene);
  paintStageField(scene, { core: { x: 0.5, y: 0.86 }, reach: 1.25, power: 0.95 });
  const copy = drawCopy(
    scene,
    { x: P, y: H * STAGE_LADDER.copyTop, w: W - P * 2, h: H * STAGE_LADDER.copyBox },
    { align: copyAlign(scene), maxHeadlineLines: 4, headlinePx: STAGE_LADDER.headlinePx },
  );
  const copyBottom = H * STAGE_LADDER.copyTop + copy.height;
  const gap = H * STAGE_LADDER.gap;

  const C = contentBox(scene);
  const bottom = C.y + C.h + H * STAGE_LADDER.bleed;
  // Back device: left of the pair, sitting lower. Both stay on the grid.
  const backTop = Math.max(copyBottom + gap + H * 0.08, H * 0.44);
  placeDevice(
    scene,
    { x: C.x, y: backTop, w: C.w * 0.54, h: bottom - backTop },
    { tilt: -6, align: 'bottom', shadow: 0.7, frame: { shadow: 'soft' } },
  );
  const frontTop = Math.max(copyBottom + gap, H * 0.36);
  placeDevice(
    scene,
    { x: C.x + C.w * 0.42, y: frontTop, w: C.w * 0.58, h: bottom - frontTop },
    { tilt: 4, align: 'bottom', shadow: 0 },
  );
};

/** 15. Device inside an arch. */
const arch: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene);
  drawCopy(scene, { x: P, y: H * 0.055, w: W - P * 2, h: H * 0.2 }, { align: 'center', maxHeadlineLines: 2 });

  const C = contentBox(scene);
  const ax = C.x + C.w * 0.09;
  const aw = C.w * 0.82;
  const top = H * 0.29;
  const r = aw / 2;
  const foot = C.y + C.h;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ax, foot);
  ctx.lineTo(ax, top + r);
  ctx.arc(ax + r, top + r, r, Math.PI, 0);
  ctx.lineTo(ax + aw, foot);
  ctx.closePath();
  const g = ctx.createLinearGradient(ax, top, ax + aw, H);
  g.addColorStop(0, alpha(theme.palette.accent, 0.9));
  g.addColorStop(1, alpha(mix(theme.palette.accent, theme.palette.accentAlt, 0.8), 0.95));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();

  placeDevice(
    scene,
    { x: ax + aw * 0.12, y: top + r * 0.55, w: aw * 0.76, h: foot - (top + r * 0.55) },
    { align: 'bottom' },
  );
};

/** 16. Horizontal route line with stops, device below. */
const timeline: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene);
  drawCopy(scene, { x: P, y: H * 0.055, w: W - P * 2, h: H * 0.2 }, { align: 'left', maxHeadlineLines: 2 });

  const lineY = H * 0.32;
  ctx.save();
  ctx.strokeStyle = alpha(theme.palette.ink, 0.28);
  ctx.lineWidth = 2 * u;
  ctx.beginPath();
  ctx.moveTo(P, lineY);
  ctx.lineTo(W - P, lineY);
  ctx.stroke();
  const stops = [P + 6 * u, W * 0.46, W - P - 6 * u];
  stops.forEach((x, i) => {
    ctx.beginPath();
    ctx.arc(x, lineY, 9 * u, 0, Math.PI * 2);
    ctx.fillStyle = i === 1 ? theme.palette.accent : theme.palette.bg;
    ctx.fill();
    ctx.strokeStyle = i === 1 ? theme.palette.accent : alpha(theme.palette.ink, 0.5);
    ctx.stroke();
  });
  ctx.restore();
  // Stop names are the author's, not the layout's.
  const labels = (scene.copy.stops ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 3);
  labels.forEach((label, i) => {
    const last = labels.length - 1;
    ctx.save();
    ctx.font = styleFont({ ...theme.typography.badge, uppercase: true }, 20 * u);
    ctx.fillStyle = alpha(theme.palette.ink, i === 1 || last === 0 ? 0.9 : 0.5);
    ctx.textBaseline = 'top';
    ctx.textAlign = i === 0 ? 'left' : i === last ? 'right' : 'center';
    const x = labels.length === 2 ? (i === 0 ? stops[0] : stops[2]) : stops[i];
    ctx.fillText(label.toUpperCase(), x, lineY + 20 * u);
    ctx.restore();
  });

  const C = contentBox(scene);
  placeDevice(scene, { x: C.x + C.w * 0.16, y: H * 0.42, w: C.w * 0.68, h: C.y + C.h - H * 0.42 });
};

/** 17. Oversized quotation mark, device in the corner. */
const quote: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene);
  ctx.save();
  paintStageField(scene, { core: { x: 0.3, y: 0.86 }, reach: 1.2, power: 0.9 });
  const copy = drawCopy(
    scene,
    { x: P + W * 0.02, y: H * STAGE_LADDER.copyTop, w: W - P * 2 - W * 0.04, h: H * STAGE_LADDER.copyBox },
    { align: 'left', maxHeadlineLines: 4, headlinePx: STAGE_LADDER.headlinePx },
  );
  const copyBottom = H * STAGE_LADDER.copyTop + copy.height;
  const C = contentBox(scene);
  const qDevW = C.w * 0.72;
  const qTop = Math.max(copyBottom + H * STAGE_LADDER.gap, H * 0.44);
  placeDevice(scene, { x: mirrorX(scene, C.x + C.w * 0.28, qDevW), y: qTop, w: qDevW, h: C.y + C.h + H * STAGE_LADDER.bleed - qTop }, { align: 'bottom', tilt: -4, shadow: 0 });
  void u;
};

/** 18. A coloured column with narrow copy, device on the seam. */
const duoPanel: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene);
  const colW = W * 0.44;
  const colX = scene.rtl ? W - colW : 0;
  const g = ctx.createLinearGradient(colX, 0, colX, H);
  g.addColorStop(0, theme.palette.accent);
  g.addColorStop(1, mix(theme.palette.accent, theme.palette.accentAlt, 0.7));
  ctx.fillStyle = g;
  ctx.fillRect(colX, 0, colW, H);
  const ink = readableInk(theme.palette.accent, '#ffffff', '#0b0b12');

  drawKicker(scene, scene.project.app.name, scene.rtl ? W - P : P, H * 0.07, {
    color: alpha(ink, 0.8),
    size: 22,
    align: scene.rtl ? 'right' : 'left',
  });
  drawCopy(
    scene,
    { x: scene.rtl ? W - colW + P * 0.6 : P, y: H * 0.14, w: colW - P * 1.6, h: H * 0.5 },
    { align: 'left', maxHeadlineLines: 6, headlineScale: 0.5, headlineFill: ink, subheadFill: alpha(ink, 0.78), badgeStyle: { bg: alpha(ink, 0.18), ink } },
  );

  const C = contentBox(scene);
  const panelDevX = colW + W * 0.03;
  const panelDevW = C.x + C.w - colW - W * 0.03;
  placeDevice(
    scene,
    { x: mirrorX(scene, panelDevX, panelDevW), y: H * 0.24, w: panelDevW, h: C.y + C.h - H * 0.24 },
    { tilt: -3 },
  );
  void u;
};

/** 19. Three cards peeking from the bottom edge. */
const stackPeek: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene);
  drawCopy(scene, { x: P, y: H * 0.055, w: W - P * 2, h: H * 0.2 }, { align: 'left', maxHeadlineLines: 2 });

  const C = contentBox(scene);
  const cardW = C.w * 0.56;
  const cardH = C.h * 0.42;
  const offsets = [
    { x: C.x + C.w * 0.02, y: H * 0.42, r: -6 },
    { x: C.x + C.w * 0.16, y: H * 0.5, r: -2 },
    { x: C.x + C.w * 0.3, y: H * 0.56, r: 3 },
  ];
  offsets.forEach((o, i) => {
    ctx.save();
    ctx.translate(o.x + cardW / 2, o.y + cardH / 2);
    ctx.rotate((o.r * Math.PI) / 180);
    ctx.translate(-cardW / 2, -cardH / 2);
    fillRoundRect(ctx, 0, 0, cardW, cardH, 34 * u, theme.palette.surface);
    ctx.save();
    roundRectPath(ctx, 0, 0, cardW, cardH, 34 * u);
    ctx.clip();
    if (scene.image) {
      const img = scene.image;
      const sh = img.height * 0.5;
      drawImageCrop(ctx, img, 0, (img.height - sh) * (i / 3), img.width, sh, 0, 0, cardW, cardH);
    }
    ctx.restore();
    strokeRoundRect(ctx, 0, 0, cardW, cardH, 34 * u, alpha(theme.palette.ink, 0.1), 2 * u);
    ctx.restore();
  });
};

/** 20. Screenshot as a framed print, copy on a band below. */
const frameInset: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene);
  const frame = { x: P, y: H * 0.09, w: W - P * 2, h: H * 0.56 };
  fillRoundRect(ctx, frame.x, frame.y, frame.w, frame.h, 40 * u, theme.palette.surface);
  const inset = 22 * u;
  ctx.save();
  roundRectPath(ctx, frame.x + inset, frame.y + inset, frame.w - inset * 2, frame.h - inset * 2, 26 * u);
  ctx.clip();
  if (scene.image) {
    const img = scene.image;
    const innerW = frame.w - inset * 2;
    const innerH = frame.h - inset * 2;
    // Contain, never crop: a framed print shows the whole screen.
    const scale = Math.min(innerW / img.width, innerH / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ctx.drawImage(img, frame.x + inset + (innerW - dw) / 2, frame.y + inset + (innerH - dh) / 2, dw, dh);
  } else {
    ctx.fillStyle = alpha(theme.palette.ink, 0.08);
    ctx.fillRect(frame.x, frame.y, frame.w, frame.h);
  }
  ctx.restore();
  strokeRoundRect(ctx, frame.x, frame.y, frame.w, frame.h, 40 * u, alpha(theme.palette.ink, 0.16), 2 * u);

  const bandY = H * 0.68;
  drawCopy(scene, { x: P, y: bandY, w: W - P * 2, h: H * 0.26 }, { align: copyAlign(scene), maxHeadlineLines: 3 });
  void u;
};


/* ── The three poster directions ────────────────────────────────────────
 * Each gives the device most of the frame, puts the copy on a ladder
 * (eyebrow, headline, support), and grounds the phone: a panel behind it, a
 * shelf under it, a lit floor. Same inputs, three different rooms.
 */

/** Plinth: a soft panel holds the phone, a shelf line and its shadow catch it. */
const plinth: LayoutFn = (scene) => {
  const { ctx, W, H, theme } = scene;
  const P = pad(scene);
  const C = contentBox(scene);
  const copy = drawCopy(scene, { x: P, y: H * 0.055, w: W - P * 2, h: H * 0.3 }, { align: copyAlign(scene) });
  const copyBottom = H * 0.055 + copy.height;
  const shelf = C.y + C.h - H * 0.055;
  const top = Math.max(copyBottom + H * 0.065, H * 0.27);
  const panel = { x: P * 0.72, y: top - H * 0.008, w: W - P * 1.44, h: shelf - top + H * 0.045 };
  const panelFill = ctx.createLinearGradient(0, panel.y, 0, panel.y + panel.h);
  panelFill.addColorStop(0, alpha(mix(theme.palette.bg, '#FFFFFF', 0.14), 0.5));
  panelFill.addColorStop(1, alpha(mix(theme.palette.bg, '#000000', 0.25), 0.35));
  fillRoundRect(ctx, panel.x, panel.y, panel.w, panel.h, W * 0.055, panelFill);
  strokeRoundRect(ctx, panel.x, panel.y, panel.w, panel.h, W * 0.055, alpha(mix(theme.palette.bg, '#FFFFFF', 0.3), 0.25), Math.max(1, W * 0.0012));
  const shadow = ctx.createRadialGradient(W / 2, shelf, 0, W / 2, shelf, W * 0.42);
  shadow.addColorStop(0, alpha('#000000', 0.42));
  shadow.addColorStop(1, alpha('#000000', 0));
  ctx.save();
  ctx.translate(0, shelf);
  ctx.scale(1, 0.12);
  ctx.fillStyle = shadow;
  ctx.fillRect(-W, -W * 0.42, W * 3, W * 0.84);
  ctx.restore();
  placeDevice(scene, { x: panel.x, y: top, w: panel.w, h: shelf - top - H * 0.02 }, { align: 'bottom', shadow: 1.5 });
  ctx.strokeStyle = alpha(mix(theme.palette.bg, '#FFFFFF', 0.45), 0.35);
  ctx.lineWidth = Math.max(1, W * 0.0015);
  ctx.beginPath();
  ctx.moveTo(C.x, shelf);
  ctx.lineTo(C.x + C.w, shelf);
  ctx.stroke();
};

/** Halo: the phone on a lit stage, copy hanging off the bottom left. */
const halo: LayoutFn = (scene) => {
  const { ctx, W, H, theme } = scene;
  const P = pad(scene);
  const cx = W * 0.62;
  const stage = ctx.createRadialGradient(cx, H * 0.5, H * 0.02, cx, H * 0.5, H * 0.62);
  stage.addColorStop(0, alpha(mix(theme.palette.bg, theme.palette.accent, 0.5), 0.55));
  stage.addColorStop(0.55, alpha(mix(theme.palette.bg, theme.palette.accent, 0.2), 0.3));
  stage.addColorStop(1, alpha(theme.palette.bg, 0));
  ctx.fillStyle = stage;
  ctx.fillRect(0, 0, W, H);
  const deviceTop = H * 0.03;
  const deviceBottom = H * 0.655;
  placeDevice(scene, { x: 0, y: deviceTop, w: W, h: deviceBottom - deviceTop }, { align: 'top', shadow: 1.3 });
  drawCopy(
    scene,
    { x: P, y: H * 0.665, w: W - P * 2, h: H * 0.30 },
    { align: 'left', anchor: 'bottom', maxHeadlineLines: 3 },
  );
  const vignette = ctx.createRadialGradient(W / 2, H / 2, W * 0.35, W / 2, H / 2, W * 0.95);
  vignette.addColorStop(0, alpha('#000000', 0));
  vignette.addColorStop(1, alpha('#000000', 0.35));
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);
};

/** Band stack: a colour band carries the copy, the phone breaks out of it. */
const bandStack: LayoutFn = (scene) => {
  const { ctx, W, H, theme } = scene;
  const P = pad(scene);
  const C = contentBox(scene);
  const bandBottom = H * 0.40;
  ctx.fillStyle = theme.palette.surface;
  ctx.fillRect(0, 0, W, bandBottom);
  ctx.fillStyle = alpha(theme.palette.accent, 0.9);
  ctx.fillRect(0, bandBottom - H * 0.006, W, H * 0.006);
  drawCopy(
    scene,
    { x: P, y: H * 0.075, w: W - P * 2, h: bandBottom - H * 0.17 },
    { align: copyAlign(scene), headlineFill: theme.palette.surfaceInk, subheadFill: alpha(theme.palette.surfaceInk, 0.75) },
  );
  const top = H * 0.30;
  const bottom = C.y + C.h - H * 0.035;
  const ground = bottom + H * 0.012;
  const shadow = ctx.createRadialGradient(W / 2, ground, 0, W / 2, ground, W * 0.40);
  shadow.addColorStop(0, alpha('#000000', 0.34));
  shadow.addColorStop(1, alpha('#000000', 0));
  ctx.save();
  ctx.translate(0, ground);
  ctx.scale(1, 0.14);
  ctx.fillStyle = shadow;
  ctx.fillRect(-W, -W * 0.4, W * 3, W * 0.8);
  ctx.restore();
  placeDevice(scene, { x: W * 0.13, y: top, w: W * 0.74, h: bottom - top }, { align: 'bottom', shadow: 1.6 });
};


/** Stage: the phone stands in a field of light, with a type ladder above it.
 *
 * The four things this composition guarantees, which the theme pass is aiming
 * at everywhere: the device takes most of the card height; there is a lit field
 * behind it so it reads as an object in a room; the light comes from somewhere
 * rather than starting at a line; and the copy is a ladder, not a slab.
 *
 * The field has no edges. It bleeds off the left, right and bottom of the card
 * and its top is a falloff, because a shape whose boundary you can see reads as
 * a card sitting behind another card, not as depth.
 */
/**
 * The type ladder for the stage family, in one place. Every card on any stage
 * composition reads its headline size, its copy block and the air under the copy
 * from here, so the ladder is one change rather than one per theme.
 */
export const STAGE_LADDER = {
  /** The headline rung, in card units on a 1320-wide card. The composition sets
   * it, not the theme, so forty-two themes share one headline size and the fit
   * decides the rest. */
  headlinePx: 114,
  /** Top of the copy block, as a fraction of card height. */
  copyTop: 0.05,
  /** Height the copy block may use, as a fraction of card height. */
  copyBox: 0.3,
  /** Designed air between the copy block and the top of the phone. */
  gap: 0.022,
  /** How far the phone runs past the bottom edge of the card. */
  bleed: 0.16,
};

type StageField = {
  /** Centre of the light, in card fractions. */
  core: { x: number; y: number };
  /** Reach of the light, as a multiple of the card width. */
  reach: number;
  /** How hard the core burns. 1 is the reference. */
  power?: number;
};

type StageVariant = {
  field: StageField;
  copy?: 'left' | 'center';
  device?: { side?: 'left' | 'center' | 'right'; scale?: number; tilt?: number; inset?: number };
};

/**
 * The field: an elliptical pool of the theme's own accent, painted over the whole
 * card so no boundary exists anywhere. Its core sits below the copy block, so the
 * type keeps the darker upper field and the light belongs to the phone. The inner
 * radius is where the pool starts, which is why the copy is never washed.
 */
function paintStageField(scene: Scene, field: StageField): void {
  const { ctx, W, H, theme } = scene;
  const cx = W * field.core.x;
  const cy = H * field.core.y;
  const r0 = H * 0.34;
  const r1 = Math.max(r0 + W * 0.6, W * field.reach);
  const power = field.power ?? 1;
  // On a pale card a mix of the card's own colour is a tint, not light: the pool
  // has to be brighter than the card, so it is mixed toward white instead.
  // On a pale card the accent has to carry the field: a mix of the card's own
  // colour is a tint nobody sees, and mixing toward white washes the accent out
  // of a card that is already nearly white. So a pale card gets a deeper accent
  // mix, and the pool reads as light falling on paper.
  const pale = luminance(theme.palette.bg) > 0.62;
  const core = mix(theme.palette.bg, theme.palette.accent, pale ? 0.82 : 0.62);
  const mid = mix(theme.palette.bg, theme.palette.accent, pale ? 0.42 : 0.26);
  const edge = mix(theme.palette.bg, theme.palette.accent, pale ? 0.14 : 0.1);
  const g = ctx.createRadialGradient(cx, cy, r0, cx, cy, r1);
  g.addColorStop(0, alpha(core, (pale ? 1 : 0.92) * power));
  g.addColorStop(0.45, alpha(mid, (pale ? 0.72 : 0.55) * power));
  g.addColorStop(0.78, alpha(edge, (pale ? 0.3 : 0.2) * power));
  g.addColorStop(1, alpha(theme.palette.bg, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

/**
 * One composition, eight settings of the light. Every variant keeps the four
 * things the bar asks for: the field has no edge, the phone is large and runs
 * past the frame so it stands in the light, the copy owns the darker upper field,
 * and the type ladder comes from STAGE_LADDER.
 */
function stageVariant(v: StageVariant): LayoutFn {
  return (scene) => {
    const { W, H } = scene;
    const P = pad(scene);
    paintStageField(scene, v.field);
    const align = v.copy ?? copyAlign(scene);
    const copy = drawCopy(
      scene,
      { x: P, y: H * STAGE_LADDER.copyTop, w: W - P * 2, h: H * STAGE_LADDER.copyBox },
      { align, headlinePx: STAGE_LADDER.headlinePx },
    );
    const copyBottom = H * STAGE_LADDER.copyTop + copy.height;
    const top = copyBottom + H * STAGE_LADDER.gap;
    const bottom = H * (1 + STAGE_LADDER.bleed);
    const side = v.device?.side ?? 'center';
    // An inset keeps a tilted phone's bezel inside the card: a tilt fitted to the
    // full width slices the frame on the card edge, which reads as a crop error.
    const inset = v.device?.inset ?? 0;
    const boxW = (side === 'center' ? W : W * 0.84) - W * inset * 2;
    const boxX = (side === 'left' ? 0 : side === 'right' ? W - boxW - W * inset * 2 : 0) + W * inset;
    placeDevice(
      scene,
      { x: boxX, y: top, w: boxW, h: bottom - top },
      { align: 'bottom', scale: v.device?.scale ?? 1, tilt: v.device?.tilt, shadow: 0 },
    );
  };
}

const stage = stageVariant({ field: { core: { x: 0.5, y: 0.74 }, reach: 0.95 } });
const stageLeft = stageVariant({ field: { core: { x: 0.26, y: 0.7 }, reach: 0.9 }, device: { side: 'right', inset: 0.03 } });
const stageRight = stageVariant({ field: { core: { x: 0.74, y: 0.7 }, reach: 0.9 }, device: { side: 'left', inset: 0.03 } });
const stageLow = stageVariant({ field: { core: { x: 0.5, y: 0.96 }, reach: 1.05, power: 1.1 } });
const stageTilt = stageVariant({ field: { core: { x: 0.56, y: 0.68 }, reach: 0.92 }, device: { tilt: -5, inset: 0.045 } });
const stageWide = stageVariant({ field: { core: { x: 0.5, y: 0.8 }, reach: 1.35 }, copy: 'center' });
const stageArc = stageVariant({ field: { core: { x: 0.5, y: 0.86 }, reach: 1.5, power: 0.9 } });
const stageEdge = stageVariant({ field: { core: { x: 0.14, y: 0.84 }, reach: 1.1, power: 1.05 }, device: { side: 'right', inset: 0.03 } });

export const LAYOUTS: Record<LayoutId, LayoutFn> = {
  'hero-top': heroTop,
  'hero-bottom': heroBottom,
  'split-diagonal': splitDiagonal,
  'poster-type': posterType,
  'cards-stack': cardsStack,
  orbital,
  magazine,
  'grid-tiles': gridTiles,
  'duotone-strip': duotoneStrip,
  'tilt-stack': tiltStack,
  spotlight,
  ribbon,
  'big-number': bigNumber,
  'double-device': doubleDevice,
  arch,
  timeline,
  quote,
  'duo-panel': duoPanel,
  'stack-peek': stackPeek,
  'frame-inset': frameInset,
  plinth,
  halo,
  'band-stack': bandStack,
  stage,
  'stage-left': stageLeft,
  'stage-right': stageRight,
  'stage-low': stageLow,
  'stage-tilt': stageTilt,
  'stage-wide': stageWide,
  'stage-arc': stageArc,
  'stage-edge': stageEdge,
};

export const LAYOUT_LABELS: Record<LayoutId, string> = {
  'hero-top': 'Headline above, device rising from the bottom',
  'hero-bottom': 'Device cropped at the top, copy on a solid band',
  'split-diagonal': 'Angled colour field with a tilted device',
  'poster-type': 'Poster-scale type with a device window',
  'cards-stack': 'Device in a floating card with chips',
  orbital: 'Device inside orbit rings',
  magazine: 'Editorial page with rules and a serif headline',
  'grid-tiles': 'Mosaic of screen crops',
  'duotone-strip': 'Full-bleed duotone screen with type',
  'tilt-stack': 'Fanned screens with a tilted front device',
  spotlight: 'Lit stage, single device, deep shadow',
  ribbon: 'Ribbon band carrying the copy',
  'big-number': 'One oversized statistic beside the device',
  'double-device': 'Two devices, one behind the other',
  arch: 'Device inside an arch',
  timeline: 'Route line with stops, device below',
  quote: 'Oversized quotation mark with the device in the corner',
  'duo-panel': 'Coloured column of narrow copy, device on the seam',
  'stack-peek': 'Three cards peeking from the bottom edge',
  'frame-inset': 'Screenshot as a framed print above a copy band',
  plinth: 'Device on a lit shelf, panel behind it',
  halo: 'Phone on a lit stage, copy hanging off the bottom',
  'band-stack': 'Colour band carries the copy, the phone breaks out of it',
  stage: 'Phone standing in a field of light, copy above it',
  'stage-left': 'Field of light off the left, phone to the right',
  'stage-right': 'Field of light off the right, phone to the left',
  'stage-low': 'Light rising from the bottom edge under the phone',
  'stage-tilt': 'Phone tilted a few degrees inside the field',
  'stage-wide': 'Broad field, centred copy, a larger phone',
  'stage-arc': 'Wide arc of light across the lower card',
  'stage-edge': 'Light pooled in the bottom corner, phone across it',
};

/** Paint the composed scene for a portrait target. */
export function paintLayout(scene: Scene, layout: LayoutId): void {
  const fn = LAYOUTS[layout] ?? LAYOUTS['hero-top'];
  fn(scene);
  paintNumber(scene);
}
