import { alpha, darken, lighten, mix, readableInk } from './color.js';
import { drawCopy, drawKicker, hairline } from './copyblock.js';
import { drawChip, paintDecor } from './decor.js';
import { deviceBox, drawDevice } from './frames.js';
import { fillRoundRect, roundRectPath, slantedBandPath, strokeRoundRect } from './shapes.js';
import { styleFont } from './text.js';
import type { Ctx, LayoutId, Scene } from './types.js';

type LayoutFn = (scene: Scene) => void;

const pad = (scene: Scene): number => scene.W * 0.078;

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

function device(scene: Scene, box: { x: number; y: number; w: number; h: number }, scale = 1, align: 'center' | 'top' | 'bottom' = 'center'): void {
  const rect = deviceBox(scene.device.aspect, box, { bezelRatio: scene.device.bezel, align, scale });
  drawDevice(scene.ctx, {
    rect,
    device: scene.device,
    frame: scene.theme.frame,
    image: scene.image,
    media: scene.screen.media,
    showFrame: scene.project.settings.showFrame,
    tint: scene.screen.media?.tint,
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

/** A device sized by width fraction, free to run past the canvas edge. */
function deviceOverflow(scene: Scene, widthFrac: number, yFrac: number, tilt = 0): void {
  const { ctx, W, H, theme } = scene;
  const w = W * widthFrac;
  const h = w / (scene.device.aspect * (1 - scene.device.bezel * 2));
  drawDevice(ctx, {
    rect: { x: (W - w) / 2, y: H * yFrac, w, h },
    device: scene.device,
    frame: { ...theme.frame, tilt },
    image: scene.image,
    media: scene.screen.media,
    showFrame: scene.project.settings.showFrame,
    tint: scene.screen.media?.tint,
  });
}

/** 1. Copy block up top, device rising from the bottom edge. */
const heroTop: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene);
  drawCopy(scene, { x: P, y: H * 0.082, w: W - P * 2, h: H * 0.28 }, { align: copyAlign(scene) });
  deviceOverflow(scene, 0.86, 0.44);
  if (theme.options?.floorGlow !== false) {
    const g = ctx.createRadialGradient(W / 2, H * 0.44, 0, W / 2, H * 0.44, W * 0.7);
    g.addColorStop(0, alpha(theme.palette.accent, 0.22));
    g.addColorStop(1, alpha(theme.palette.accent, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, H * 0.24, W, H * 0.4);
  }
  void u;
};

/** 2. Device cropped by the top edge, copy sitting on a solid band below. */
const heroBottom: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene);
  deviceOverflow(scene, 0.86, -0.14);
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
  const skew = W * 0.09;
  const bandY = H * 0.52;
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
  deviceOverflow(scene, 0.74, 0.335, -7);
  void inkOnBand;
  void u;
};

/** 4. Poster: oversized type over a colour panel the device rises out of. */
const posterType: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene);
  drawCopy(scene, { x: P, y: H * 0.058, w: W - P * 2, h: H * 0.26 }, { align: copyAlign(scene), maxHeadlineLines: 3, headlineScale: 1.22 });

  const panelY = H * 0.5;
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

  deviceOverflow(scene, 0.64, 0.4);
};

/** 5. Device inside a floating card, cropped by the card edge. */
const cardsStack: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene);
  drawCopy(scene, { x: P, y: H * 0.055, w: W - P * 2, h: H * 0.2 }, { align: copyAlign(scene), maxHeadlineLines: 2 });

  const card = { x: W * 0.07, y: H * 0.29, w: W * 0.86, h: H * 0.68 };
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
  const w = card.w * 0.74;
  const h = w / (scene.device.aspect * (1 - scene.device.bezel * 2));
  drawDevice(ctx, {
    rect: { x: card.x + (card.w - w) / 2, y: card.y + card.h * 0.09, w, h },
    device: scene.device,
    frame: { ...theme.frame, shadow: 'soft' },
    image: scene.image,
    media: scene.screen.media,
    showFrame: scene.project.settings.showFrame,
    tint: scene.screen.media?.tint,
  });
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
  deviceOverflow(scene, 0.78, 0.29);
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

  const w = W * 0.82;
  const h = w / (scene.device.aspect * (1 - scene.device.bezel * 2));
  drawDevice(ctx, {
    rect: { x: W - P - w * 0.94, y: H * 0.5, w, h },
    device: scene.device,
    frame: theme.frame,
    image: scene.image,
    media: scene.screen.media,
    showFrame: scene.project.settings.showFrame,
    tint: scene.screen.media?.tint,
  });
};

/** 8. Four slices of the app in a mosaic, copy above. */
const gridTiles: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene) * 0.85;
  const gap = 24 * u;
  drawCopy(scene, { x: P, y: H * 0.05, w: W - P * 2, h: H * 0.2 }, { align: copyAlign(scene), maxHeadlineLines: 2 });

  const top = H * 0.27;
  const areaH = H * 0.94 - top;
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
  const w = W * 0.66;
  const h = w / (scene.device.aspect * (1 - scene.device.bezel * 2));
  for (let i = 2; i >= 1; i--) {
    ctx.save();
    ctx.translate(W / 2 + i * 34 * u, H * 0.5 - i * 26 * u);
    ctx.rotate(((i * 6 - 2) * Math.PI) / 180);
    fillRoundRect(ctx, -w / 2, -h / 2, w, h, 46 * u, alpha(theme.palette.surface, i === 1 ? 0.95 : 0.6));
    strokeRoundRect(ctx, -w / 2, -h / 2, w, h, 46 * u, alpha(theme.palette.accent, 0.28), 2 * u);
    ctx.restore();
  }
  drawCopy(scene, { x: P, y: H * 0.05, w: W - P * 2, h: H * 0.2 }, { align: copyAlign(scene), maxHeadlineLines: 2 });
  drawDevice(ctx, {
    rect: { x: (W - w) / 2, y: H * 0.33, w, h },
    device: scene.device,
    frame: { ...theme.frame, tilt: -6 },
    image: scene.image,
    media: scene.screen.media,
    showFrame: scene.project.settings.showFrame,
    tint: scene.screen.media?.tint,
  });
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
  deviceOverflow(scene, 0.8, 0.255);
  void u;
};

/** 12. Device above a ribbon carrying the copy. */
const ribbon: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene);
  device(scene, { x: 0, y: -H * 0.04, w: W, h: H * 0.72 }, 0.68, 'top');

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
  const box = { x: leftW + W * 0.02, y: H * 0.02, w: W - leftW - P, h: H * 0.96 };
  drawDevice(ctx, {
    rect: deviceBox(scene.device.aspect, box, { bezelRatio: scene.device.bezel, align: 'center', scale: 1 }),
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

  const box = { x: W * 0.66, y: -H * 0.06, w: W * 0.42, h: H * 1.08 };
  drawDevice(ctx, {
    rect: deviceBox(scene.device.aspect, box, { bezelRatio: scene.device.bezel, align: 'top', scale: 0.86 }),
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
  drawCopy(scene, { x: P, y: H * 0.06, w: W * 0.74, h: H * 0.2 }, { align: 'left', maxHeadlineLines: 2 });
  const dw = W * 0.66;
  const dh = dw / (scene.device.aspect * (1 - scene.device.bezel * 2));
  drawDevice(ctx, {
    rect: { x: W * 0.36, y: H * 0.25, w: dw, h: dh },
    device: scene.device,
    frame: { ...theme.frame, tilt: -3 },
    image: scene.image,
    media: scene.screen.media,
    showFrame: scene.project.settings.showFrame,
    tint: scene.screen.media?.tint,
  });

  // The statistic belongs to the screen, not the theme: a layout must never
  // invent a number for someone's app. No stat in the copy, nothing drawn.
  const stat = (scene.copy.stat ?? '').trim();
  const label = (scene.copy.statLabel ?? '').trim();
  if (stat) {
    const gutter = W * 0.36 - P - 10 * u;
    const statStyle = { ...theme.typography.headline, uppercase: false };
    let size = W * 0.22;
    ctx.save();
    for (let i = 0; i < 24 && size > 26 * u; i++) {
      ctx.font = styleFont(statStyle, size);
      if (ctx.measureText(stat).width <= gutter) break;
      size *= 0.92;
    }
    ctx.fillStyle = theme.palette.accent;
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillText(stat, P, H * 0.9);
    if (label) {
      const labelStyle = { ...theme.typography.badge, uppercase: true };
      let labelSize = 24 * u;
      for (let i = 0; i < 16 && labelSize > 13 * u; i++) {
        ctx.font = styleFont(labelStyle, labelSize);
        if (ctx.measureText(label).width <= gutter) break;
        labelSize *= 0.93;
      }
      ctx.fillStyle = alpha(theme.palette.ink, 0.72);
      ctx.fillText(label.toUpperCase(), P + 2 * u, H * 0.945);
    }
    ctx.restore();
  }
};

/** 14. Two devices, one behind the other. */
const doubleDevice: LayoutFn = (scene) => {
  const { ctx, W, H, theme } = scene;
  const P = pad(scene);
  drawCopy(scene, { x: P, y: H * 0.055, w: W - P * 2, h: H * 0.19 }, { align: copyAlign(scene), maxHeadlineLines: 2 });

  const back = W * 0.5;
  const backH = back / (scene.device.aspect * (1 - scene.device.bezel * 2));
  drawDevice(ctx, {
    rect: { x: W * 0.08, y: H * 0.44, w: back, h: backH },
    device: scene.device,
    frame: { ...theme.frame, tilt: -6, shadow: 'soft' },
    image: scene.image,
    media: scene.screen.media,
    showFrame: scene.project.settings.showFrame,
    tint: scene.screen.media?.tint,
    shadow: 0.7,
  });

  const front = W * 0.56;
  const frontH = front / (scene.device.aspect * (1 - scene.device.bezel * 2));
  drawDevice(ctx, {
    rect: { x: W * 0.4, y: H * 0.36, w: front, h: frontH },
    device: scene.device,
    frame: { ...theme.frame, tilt: 4 },
    image: scene.image,
    media: scene.screen.media,
    showFrame: scene.project.settings.showFrame,
    tint: scene.screen.media?.tint,
  });
};

/** 15. Device inside an arch. */
const arch: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene);
  drawCopy(scene, { x: P, y: H * 0.055, w: W - P * 2, h: H * 0.2 }, { align: 'center', maxHeadlineLines: 2 });

  const ax = W * 0.13;
  const aw = W * 0.74;
  const top = H * 0.29;
  const r = aw / 2;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ax, H + 40 * u);
  ctx.lineTo(ax, top + r);
  ctx.arc(ax + r, top + r, r, Math.PI, 0);
  ctx.lineTo(ax + aw, H + 40 * u);
  ctx.closePath();
  const g = ctx.createLinearGradient(ax, top, ax + aw, H);
  g.addColorStop(0, alpha(theme.palette.accent, 0.9));
  g.addColorStop(1, alpha(mix(theme.palette.accent, theme.palette.accentAlt, 0.8), 0.95));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();

  const w = W * 0.58;
  const h = w / (scene.device.aspect * (1 - scene.device.bezel * 2));
  drawDevice(ctx, {
    rect: { x: (W - w) / 2, y: top + r * 0.55, w, h },
    device: scene.device,
    frame: theme.frame,
    image: scene.image,
    media: scene.screen.media,
    showFrame: scene.project.settings.showFrame,
    tint: scene.screen.media?.tint,
  });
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

  deviceOverflow(scene, 0.66, 0.42);
};

/** 17. Oversized quotation mark, device in the corner. */
const quote: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene);
  ctx.save();
  ctx.font = styleFont({ ...theme.typography.headline, uppercase: false }, W * 0.42);
  ctx.fillStyle = alpha(theme.palette.accent, 0.22);
  ctx.textBaseline = 'top';
  ctx.fillText('\u201C', P - W * 0.03, H * 0.02);
  ctx.restore();

  drawCopy(scene, { x: P + W * 0.02, y: H * 0.22, w: W - P * 2 - W * 0.04, h: H * 0.3 }, { align: 'left', maxHeadlineLines: 4, headlineScale: 1.05 });
  const w = W * 0.62;
  const h = w / (scene.device.aspect * (1 - scene.device.bezel * 2));
  drawDevice(ctx, {
    rect: { x: W - P - w, y: H * 0.56, w, h },
    device: scene.device,
    frame: { ...theme.frame, tilt: -4 },
    image: scene.image,
    media: scene.screen.media,
    showFrame: scene.project.settings.showFrame,
    tint: scene.screen.media?.tint,
  });
  void u;
};

/** 18. A coloured column with narrow copy, device on the seam. */
const duoPanel: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene);
  const colW = W * 0.44;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, theme.palette.accent);
  g.addColorStop(1, mix(theme.palette.accent, theme.palette.accentAlt, 0.7));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, colW, H);
  const ink = readableInk(theme.palette.accent, '#ffffff', '#0b0b12');

  drawKicker(scene, scene.project.app.name, P, H * 0.07, { color: alpha(ink, 0.8), size: 22 });
  drawCopy(
    scene,
    { x: P, y: H * 0.14, w: colW - P * 1.6, h: H * 0.5 },
    { align: 'left', maxHeadlineLines: 6, headlineScale: 0.5, headlineFill: ink, subheadFill: alpha(ink, 0.78), badgeStyle: { bg: alpha(ink, 0.18), ink } },
  );

  const w = W * 0.6;
  const h = w / (scene.device.aspect * (1 - scene.device.bezel * 2));
  drawDevice(ctx, {
    rect: { x: colW + W * 0.02, y: H * 0.28, w, h },
    device: scene.device,
    frame: { ...theme.frame, tilt: -3 },
    image: scene.image,
    media: scene.screen.media,
    showFrame: scene.project.settings.showFrame,
    tint: scene.screen.media?.tint,
  });
  void u;
};

/** 19. Three cards peeking from the bottom edge. */
const stackPeek: LayoutFn = (scene) => {
  const { ctx, W, H, u, theme } = scene;
  const P = pad(scene);
  drawCopy(scene, { x: P, y: H * 0.055, w: W - P * 2, h: H * 0.2 }, { align: 'left', maxHeadlineLines: 2 });

  const cardW = W * 0.62;
  const cardH = H * 0.42;
  const offsets = [
    { x: W * 0.06, y: H * 0.42, r: -6 },
    { x: W * 0.2, y: H * 0.5, r: -2 },
    { x: W * 0.34, y: H * 0.58, r: 3 },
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
};

/** Paint the composed scene for a portrait target. */
export function paintLayout(scene: Scene, layout: LayoutId): void {
  const fn = LAYOUTS[layout] ?? LAYOUTS['hero-top'];
  fn(scene);
  paintNumber(scene);
}
