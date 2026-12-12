import { alpha, lighten, rand } from './color.js';
function angleToPoints(angleDeg, w, h) {
    const a = ((angleDeg % 360) * Math.PI) / 180;
    const cx = w / 2;
    const cy = h / 2;
    const len = Math.abs(Math.cos(a)) * w + Math.abs(Math.sin(a)) * h;
    return [cx - (Math.cos(a) * len) / 2, cy - (Math.sin(a) * len) / 2, cx + (Math.cos(a) * len) / 2, cy + (Math.sin(a) * len) / 2];
}
function linearGradient(ctx, w, h, colors, angle) {
    const [x0, y0, x1, y1] = angleToPoints(angle, w, h);
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    colors.forEach((c, i) => g.addColorStop(colors.length === 1 ? 0 : i / (colors.length - 1), c));
    return g;
}
/** Paint the theme background. Host-agnostic so browser and Node agree. */
export function paintBackground(ctx, W, H, spec, palette) {
    const colors = spec.colors.length ? spec.colors : [palette.bg, palette.bgAlt];
    const intensity = spec.intensity ?? 1;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    switch (spec.kind) {
        case 'solid': {
            ctx.fillStyle = colors[0];
            ctx.fillRect(0, 0, W, H);
            break;
        }
        case 'gradient': {
            ctx.fillStyle = linearGradient(ctx, W, H, colors, spec.angle ?? 100);
            ctx.fillRect(0, 0, W, H);
            break;
        }
        case 'mesh': {
            ctx.fillStyle = linearGradient(ctx, W, H, [colors[0], colors[1] ?? colors[0]], spec.angle ?? 100);
            ctx.fillRect(0, 0, W, H);
            const blobs = [
                { x: 0.18, y: 0.14, r: 0.85, c: colors[2] ?? palette.accent },
                { x: 0.86, y: 0.3, r: 0.7, c: colors[3] ?? palette.accentAlt },
                { x: 0.5, y: 0.82, r: 0.95, c: colors[4] ?? palette.accent },
            ];
            for (const b of blobs) {
                const g = ctx.createRadialGradient(b.x * W, b.y * H, 0, b.x * W, b.y * H, b.r * W);
                g.addColorStop(0, alpha(b.c, 0.55 * intensity));
                g.addColorStop(0.55, alpha(b.c, 0.22 * intensity));
                g.addColorStop(1, alpha(b.c, 0));
                ctx.fillStyle = g;
                ctx.fillRect(0, 0, W, H);
            }
            break;
        }
        case 'rays': {
            ctx.fillStyle = linearGradient(ctx, W, H, [colors[0], colors[1] ?? colors[0]], spec.angle ?? 90);
            ctx.fillRect(0, 0, W, H);
            const cx = W * 0.5;
            const cy = H * 0.18;
            const rays = 14;
            ctx.fillStyle = alpha(colors[2] ?? palette.accent, 0.16 * intensity);
            for (let i = 0; i < rays; i++) {
                const a0 = (i / rays) * Math.PI * 2;
                const a1 = a0 + Math.PI / rays / 1.6;
                ctx.beginPath();
                ctx.moveTo(cx, cy);
                ctx.lineTo(cx + Math.cos(a0) * W * 2, cy + Math.sin(a0) * W * 2);
                ctx.lineTo(cx + Math.cos(a1) * W * 2, cy + Math.sin(a1) * W * 2);
                ctx.closePath();
                ctx.fill();
            }
            break;
        }
        case 'grid': {
            ctx.fillStyle = colors[0];
            ctx.fillRect(0, 0, W, H);
            const pitch = spec.pitch ?? 88;
            ctx.strokeStyle = alpha(colors[1] ?? palette.ink, 0.1 * intensity);
            ctx.lineWidth = Math.max(1, W / 1320);
            ctx.beginPath();
            for (let x = pitch; x < W; x += pitch) {
                ctx.moveTo(x, 0);
                ctx.lineTo(x, H);
            }
            for (let y = pitch; y < H; y += pitch) {
                ctx.moveTo(0, y);
                ctx.lineTo(W, y);
            }
            ctx.stroke();
            break;
        }
        case 'dots': {
            ctx.fillStyle = colors[0];
            ctx.fillRect(0, 0, W, H);
            const pitch = spec.pitch ?? 64;
            const r = Math.max(1.2, (W / 1320) * 2.6);
            ctx.fillStyle = alpha(colors[1] ?? palette.ink, 0.16 * intensity);
            for (let y = pitch / 2; y < H; y += pitch) {
                for (let x = pitch / 2; x < W; x += pitch) {
                    ctx.beginPath();
                    ctx.arc(x, y, r, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
            break;
        }
        case 'waves': {
            ctx.fillStyle = linearGradient(ctx, W, H, [colors[0], colors[1] ?? colors[0]], spec.angle ?? 90);
            ctx.fillRect(0, 0, W, H);
            const bands = 5;
            for (let i = 0; i < bands; i++) {
                const yBase = H * (0.32 + i * 0.13);
                const amp = H * 0.035 * (1 - i * 0.1);
                ctx.beginPath();
                ctx.moveTo(0, yBase);
                for (let x = 0; x <= W; x += W / 24) {
                    ctx.lineTo(x, yBase + Math.sin((x / W) * Math.PI * 2 + i) * amp);
                }
                ctx.lineTo(W, H);
                ctx.lineTo(0, H);
                ctx.closePath();
                ctx.fillStyle = alpha(colors[2] ?? palette.accent, (0.1 + i * 0.05) * intensity);
                ctx.fill();
            }
            break;
        }
        case 'paper': {
            ctx.fillStyle = linearGradient(ctx, W, H, [colors[0], colors[1] ?? colors[0]], spec.angle ?? 115);
            ctx.fillRect(0, 0, W, H);
            const count = Math.round((W * H) / 5200);
            ctx.fillStyle = alpha(colors[2] ?? '#000000', 0.045 * intensity);
            for (let i = 0; i < count; i++) {
                const x = rand(i * 3.1) * W;
                const y = rand(i * 7.7 + 1) * H;
                const s = 1 + rand(i * 1.3) * (W / 900);
                ctx.fillRect(x, y, s, s);
            }
            break;
        }
    }
    // A faint top light keeps flat backgrounds from looking dead.
    const glow = ctx.createLinearGradient(0, 0, 0, H * 0.6);
    glow.addColorStop(0, alpha(lighten(colors[0], 0.12), 0.16));
    glow.addColorStop(1, alpha(lighten(colors[0], 0.12), 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H * 0.6);
    ctx.restore();
}
/** Deterministic film grain, drawn as sparse 1px specks. */
export function paintGrain(ctx, W, H, strength) {
    if (strength <= 0)
        return;
    const count = Math.round(((W * H) / 900) * strength);
    ctx.save();
    for (let i = 0; i < count; i++) {
        const x = rand(i * 12.9898) * W;
        const y = rand(i * 78.233 + 3) * H;
        const v = rand(i * 43.1);
        ctx.fillStyle = v > 0.5 ? `rgba(255,255,255,${0.05 * strength})` : `rgba(0,0,0,${0.06 * strength})`;
        ctx.fillRect(x, y, 1.2, 1.2);
    }
    ctx.restore();
}
//# sourceMappingURL=background.js.map