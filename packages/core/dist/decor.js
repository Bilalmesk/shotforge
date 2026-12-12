import { alpha, rand } from './color.js';
import { blobPath, starPath } from './shapes.js';
/** Decoration layer. Each entry is a placement plus a kind, so themes stay data. */
export function paintDecor(ctx, scene) {
    const { W, H, u, theme } = scene;
    for (const d of theme.decor)
        paintOne(ctx, d, scene, W, H, u);
}
function paintOne(ctx, d, scene, W, H, u) {
    const color = d.color ?? scene.theme.palette.accent;
    const opacity = d.opacity ?? 1;
    const scale = d.scale ?? 1;
    const cx = (d.x ?? 0.5) * W;
    const cy = (d.y ?? 0.5) * H;
    ctx.save();
    ctx.globalAlpha = opacity;
    switch (d.kind) {
        case 'rings': {
            const base = W * 0.62 * scale;
            for (let i = 0; i < 4; i++) {
                ctx.beginPath();
                ctx.arc(cx, cy, base + i * W * 0.1, 0, Math.PI * 2);
                ctx.strokeStyle = alpha(color, 0.18 - i * 0.03);
                ctx.lineWidth = W * 0.004;
                ctx.stroke();
            }
            break;
        }
        case 'arcs': {
            for (let i = 0; i < 3; i++) {
                ctx.beginPath();
                ctx.arc(cx, cy, W * (0.4 + i * 0.13) * scale, Math.PI * 1.05, Math.PI * 1.95);
                ctx.strokeStyle = alpha(color, 0.4 - i * 0.1);
                ctx.lineWidth = W * 0.012 * (1 - i * 0.2);
                ctx.lineCap = 'round';
                ctx.stroke();
            }
            break;
        }
        case 'blobs': {
            for (let i = 0; i < 3; i++) {
                const g = ctx.createRadialGradient(cx + i * W * 0.08, cy - i * H * 0.04, 0, cx + i * W * 0.08, cy - i * H * 0.04, W * (0.45 + i * 0.12) * scale);
                g.addColorStop(0, alpha(color, 0.3 - i * 0.08));
                g.addColorStop(1, alpha(color, 0));
                ctx.fillStyle = g;
                ctx.fillRect(0, 0, W, H);
            }
            break;
        }
        case 'confetti': {
            const n = 26;
            for (let i = 0; i < n; i++) {
                const x = rand(i * 3.3 + 1) * W;
                const y = rand(i * 9.1 + 2) * H;
                const s = (6 + rand(i * 5.5) * 16) * u * scale;
                ctx.save();
                ctx.translate(x, y);
                ctx.rotate(rand(i * 2.2) * Math.PI);
                ctx.fillStyle = alpha(i % 3 === 0 ? scene.theme.palette.accentAlt : color, 0.5);
                if (i % 3 === 1) {
                    ctx.beginPath();
                    ctx.arc(0, 0, s * 0.6, 0, Math.PI * 2);
                    ctx.fill();
                }
                else {
                    ctx.fillRect(-s / 2, -s / 4, s, s / 2);
                }
                ctx.restore();
            }
            break;
        }
        case 'ticker': {
            const word = String(scene.theme.options?.tickerWord ?? scene.theme.name).toUpperCase();
            const size = W * 0.055 * scale;
            ctx.font = `800 ${size}px "Inter", sans-serif`;
            ctx.fillStyle = alpha(color, 0.1);
            ctx.textBaseline = 'top';
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(-Math.PI / 2);
            for (let i = 0; i < 6; i++)
                ctx.fillText(`${word}   `, 0, i * size * 1.35);
            ctx.restore();
            break;
        }
        case 'stripes': {
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(-0.6);
            for (let i = -6; i < 6; i++) {
                ctx.fillStyle = alpha(color, 0.08);
                ctx.fillRect(i * W * 0.09, -H, W * 0.03, H * 2);
            }
            ctx.restore();
            break;
        }
        case 'brackets': {
            const s = W * 0.09 * scale;
            ctx.strokeStyle = alpha(color, 0.75);
            ctx.lineWidth = W * 0.006;
            const corners = [
                [cx - s, cy - s, 1, 1],
                [cx + s, cy - s, -1, 1],
                [cx - s, cy + s, 1, -1],
                [cx + s, cy + s, -1, -1],
            ];
            for (const [x, y, dx, dy] of corners) {
                ctx.beginPath();
                ctx.moveTo(x, y + s * 0.45 * dy);
                ctx.lineTo(x, y);
                ctx.lineTo(x + s * 0.45 * dx, y);
                ctx.stroke();
            }
            break;
        }
        case 'star': {
            ctx.fillStyle = alpha(color, 0.9);
            starPath(ctx, cx, cy, W * 0.035 * scale, W * 0.008 * scale, 4, 0);
            ctx.fill();
            break;
        }
        case 'grain': {
            const count = Math.round((W * H) / 2600);
            for (let i = 0; i < count; i++) {
                const x = rand(i * 12.9) * W;
                const y = rand(i * 78.2 + 3) * H;
                ctx.fillStyle = rand(i * 43.1) > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)';
                ctx.fillRect(x, y, 1.3, 1.3);
            }
            break;
        }
        case 'blocks': {
            const bw = W * 0.62 * scale;
            const bh = H * 0.1 * scale;
            ctx.save();
            ctx.translate(cx, cy);
            ctx.fillStyle = alpha(color, 0.92);
            ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
            ctx.fillStyle = alpha(scene.theme.palette.ink, 0.9);
            ctx.fillRect(-bw / 2, bh * 0.62, bw * 0.34, bh * 0.1);
            ctx.restore();
            break;
        }
        case 'vignette': {
            const g = ctx.createRadialGradient(W / 2, H * 0.45, W * 0.25, W / 2, H * 0.5, H * 0.78);
            g.addColorStop(0, 'rgba(0,0,0,0)');
            g.addColorStop(1, `rgba(0,0,0,${0.55 * opacity})`);
            ctx.fillStyle = g;
            ctx.fillRect(0, 0, W, H);
            break;
        }
        case 'reflection': {
            const g = ctx.createLinearGradient(0, cy, 0, cy + H * 0.25 * scale);
            g.addColorStop(0, alpha(color, 0.28));
            g.addColorStop(1, alpha(color, 0));
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.ellipse(cx, cy, W * 0.3 * scale, H * 0.09 * scale, 0, 0, Math.PI * 2);
            ctx.fill();
            break;
        }
    }
    ctx.restore();
}
/** A small sticker chip, used by several layouts for feature callouts. */
export function drawChip(ctx, text, x, y, opts) {
    const size = opts.size;
    const padX = opts.padX ?? size * 0.8;
    const padY = opts.padY ?? size * 0.52;
    ctx.font = opts.font ?? `600 ${size}px "Inter", sans-serif`;
    const w = ctx.measureText(text).width + padX * 2;
    const h = size + padY * 2;
    const r = opts.radius ?? h / 2;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fillStyle = opts.bg;
    ctx.fill();
    ctx.fillStyle = opts.ink;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText(text, x + w / 2, y + h / 2 + size * 0.02);
    ctx.restore();
    return { w, h };
}
export { blobPath };
//# sourceMappingURL=decor.js.map