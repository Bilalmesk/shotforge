const FALLBACK = 'Inter';
export function fontString(font, size) {
    const style = font.italic ? 'italic ' : '';
    return `${style}${font.weight} ${Math.max(1, size)}px "${font.family}", "${FALLBACK}", sans-serif`;
}
export function styleFont(style, size) {
    return fontString(style.font, size);
}
export function measure(ctx, text, font) {
    const prev = ctx.font;
    ctx.font = font;
    const w = ctx.measureText(text).width;
    ctx.font = prev;
    return w;
}
export function wrapLines(ctx, text, font, maxWidth) {
    const words = text.replace(/\s+/g, ' ').trim().split(' ');
    if (!words.length || !words[0])
        return [];
    const lines = [];
    let line = '';
    const prev = ctx.font;
    ctx.font = font;
    for (const word of words) {
        const candidate = line ? line + ' ' + word : word;
        if (ctx.measureText(candidate).width <= maxWidth || !line) {
            line = candidate;
        }
        else {
            lines.push(line);
            line = word;
        }
    }
    if (line)
        lines.push(line);
    ctx.font = prev;
    return lines;
}
/**
 * Shrink-to-fit a text block: biggest size at or below `maxSize` where the copy
 * fits `maxLines` inside `maxWidth`, then hard-truncate at the minimum size.
 */
export function fitText(ctx, text, style, maxWidth, maxLines, opts = {}) {
    const scale = opts.scale ?? 1;
    const maxSize = (opts.maxSize ?? style.size) * scale;
    const minSize = Math.max(10, (opts.minSize ?? style.size * 0.52) * scale);
    const apply = (t) => (style.uppercase ? t.toUpperCase() : t);
    const body = apply(text);
    let size = maxSize;
    let lines = [];
    let truncated = false;
    for (let guard = 0; guard < 40; guard++) {
        const font = styleFont(style, size);
        lines = wrapLines(ctx, body, font, maxWidth);
        if (lines.length <= maxLines)
            break;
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
export function drawTrackedLine(ctx, text, x, y, trackingEm, size, align = 'left') {
    const prevAlign = ctx.textAlign;
    ctx.textAlign = 'left';
    const spacing = trackingEm * size;
    if (!spacing) {
        ctx.textAlign = align;
        ctx.fillText(text, x, y);
        ctx.textAlign = prevAlign;
        return;
    }
    const total = measure(ctx, text, ctx.font) + spacing * Math.max(0, text.length - 1);
    let cursor = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
    for (const ch of text) {
        ctx.fillText(ch, cursor, y);
        cursor += measure(ctx, ch, ctx.font) + spacing;
    }
    ctx.textAlign = prevAlign;
}
export function trackedWidth(ctx, text, trackingEm, size) {
    return measure(ctx, text, ctx.font) + trackingEm * size * Math.max(0, text.length - 1);
}
/** Draw a fitted text block and return the space it occupied. */
export function drawTextBlock(ctx, text, style, o) {
    if (!text)
        return { height: 0, fontSize: 0, lines: [] };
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
//# sourceMappingURL=text.js.map