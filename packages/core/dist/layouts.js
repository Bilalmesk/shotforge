import { alpha, darken, lighten, mix, readableInk } from './color.js';
import { drawCopy, drawKicker, hairline } from './copyblock.js';
import { drawChip } from './decor.js';
import { deviceBox, drawDevice } from './frames.js';
import { fillRoundRect, roundRectPath, slantedBandPath, strokeRoundRect } from './shapes.js';
import { styleFont } from './text.js';
const pad = (scene) => scene.W * 0.078;
function drawImageCover(ctx, img, x, y, w, h, zoom = 1) {
    if (!img)
        return;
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
function drawImageCrop(ctx, img, sx, sy, sw, sh, dx, dy, dw, dh) {
    if (!img)
        return;
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}
function copyAlign(scene) {
    const opt = scene.theme.options?.align;
    return opt === 'center' ? 'center' : 'left';
}
function device(scene, box, scale = 1, align = 'center') {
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
function paintNumber(scene) {
    if (!scene.project.settings.numbering)
        return;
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
function deviceOverflow(scene, widthFrac, yFrac, tilt = 0) {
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
const heroTop = (scene) => {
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
const heroBottom = (scene) => {
    const { ctx, W, H, u, theme } = scene;
    const P = pad(scene);
    device(scene, { x: 0, y: -H * 0.1, w: W, h: H * 0.74 }, 0.74, 'top');
    const bandY = H * 0.585;
    const radius = 72 * u;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.18)';
    ctx.shadowBlur = 60 * u;
    ctx.shadowOffsetY = -18 * u;
    fillRoundRect(ctx, -radius, bandY, W + radius * 2, H - bandY + radius, radius, theme.palette.surface);
    ctx.restore();
    drawCopy(scene, { x: P, y: bandY + 76 * u, w: W - P * 2, h: H - bandY - 150 * u }, { align: copyAlign(scene), headlineFill: theme.palette.surfaceInk, subheadFill: alpha(theme.palette.surfaceInk, 0.7), badgeStyle: { bg: alpha(theme.palette.accent, 0.16), ink: theme.palette.accent } });
};
/** 3. Angled colour field, device tilted into the lower right. */
const splitDiagonal = (scene) => {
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
    drawCopy(scene, { x: P, y: H * 0.058, w: W - P * 2, h: H * 0.24 }, { align: copyAlign(scene) });
    deviceOverflow(scene, 0.74, 0.3, -7);
    void inkOnBand;
    void u;
};
/** 4. Poster: oversized type over a colour panel the device rises out of. */
const posterType = (scene) => {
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
const cardsStack = (scene) => {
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
const orbital = (scene) => {
    const { W, H } = scene;
    const P = pad(scene);
    drawCopy(scene, { x: P, y: H * 0.055, w: W - P * 2, h: H * 0.18 }, { align: 'center', maxHeadlineLines: 2, headlineScale: 1.06 });
    deviceOverflow(scene, 0.78, 0.29);
};
/** 7. Editorial page: rules, kicker, serif headline, device running off the foot. */
const magazine = (scene) => {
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
    drawKicker(scene, scene.device.name, W - P, captionY + 26 * u, { color: alpha(theme.palette.ink, 0.4), size: 21, align: 'right' });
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
const gridTiles = (scene) => {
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
const duotoneStrip = (scene) => {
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
const tiltStack = (scene) => {
    const { ctx, W, H, u, theme } = scene;
    const P = pad(scene);
    drawCopy(scene, { x: P, y: H * 0.05, w: W - P * 2, h: H * 0.2 }, { align: copyAlign(scene), maxHeadlineLines: 2 });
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
const spotlight = (scene) => {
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
const ribbon = (scene) => {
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
    drawCopy(scene, { x: P, y: bandY + 58 * u, w: W - P * 2, h: bandH - 110 * u }, {
        align: copyAlign(scene),
        headlineFill: ink,
        subheadFill: alpha(ink, 0.75),
        badgeStyle: { bg: alpha(ink, 0.18), ink },
        maxHeadlineLines: 2,
    });
};
export const LAYOUTS = {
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
};
export const LAYOUT_LABELS = {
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
};
/** Paint the composed scene for a portrait target. */
export function paintLayout(scene, layout) {
    const fn = LAYOUTS[layout] ?? LAYOUTS['hero-top'];
    fn(scene);
    paintNumber(scene);
}
/** Landscape composition used for tablets: copy left, device right. */
export function paintLandscape(scene) {
    const { ctx, W, H, u, theme } = scene;
    const leftW = W * 0.46;
    const P = H * 0.09;
    drawCopy(scene, { x: P, y: H * 0.16, w: leftW - P * 0.4, h: H * 0.62 }, { align: 'left', maxHeadlineLines: 4, headlineScale: 0.92 });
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
export function paintFeatureGraphic(scene) {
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
    }
    else {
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
//# sourceMappingURL=layouts.js.map