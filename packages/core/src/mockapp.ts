import { alpha, darken, lighten, mix, readableInk } from './color.js';
import { fillRoundRect, roundRectPath, starPath } from './shapes.js';
import type { Ctx } from './types.js';

export type MockAppKind = 'finance' | 'habits' | 'recipes' | 'music';

interface MockPalette {
  bg: string;
  surface: string;
  ink: string;
  muted: string;
  accent: string;
  accent2: string;
}

const PALETTES: Record<MockAppKind, MockPalette> = {
  finance: { bg: '#0d1020', surface: '#171b2e', ink: '#f4f6ff', muted: '#8b93b0', accent: '#7c5cff', accent2: '#2ee6a8' },
  habits: { bg: '#fbf7f1', surface: '#ffffff', ink: '#1c1a17', muted: '#8a8279', accent: '#ff6b3d', accent2: '#2f6d5f' },
  recipes: { bg: '#fdf7ef', surface: '#ffffff', ink: '#221b14', muted: '#8d8073', accent: '#d1495b', accent2: '#2a9d8f' },
  music: { bg: '#0a0a0f', surface: '#15151d', ink: '#f6f5fb', muted: '#8e8ba0', accent: '#ff2d78', accent2: '#6b3dff' },
};

function text(ctx: Ctx, s: string, x: number, y: number, size: number, weight: number, color: string, align: 'left' | 'center' | 'right' = 'left'): void {
  ctx.save();
  ctx.font = `${weight} ${size}px "Inter", sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
  ctx.restore();
}

function statusBar(ctx: Ctx, W: number, p: MockPalette, scale: number): void {
  const y = W * 0.075;
  text(ctx, '9:41', W * 0.09, y, W * 0.038, 600, p.ink);
  const r = W * 0.028;
  const bx = W * 0.9;
  // battery
  ctx.save();
  ctx.strokeStyle = alpha(p.ink, 0.6);
  ctx.lineWidth = W * 0.004;
  roundRectPath(ctx, bx, y - r * 0.62, r * 1.5, r * 1.24, r * 0.32);
  ctx.stroke();
  ctx.fillStyle = alpha(p.ink, 0.75);
  ctx.fillRect(bx + r * 0.12, y - r * 0.44, r * 1.0, r * 0.9);
  // wifi + signal as simple arcs and bars
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = alpha(p.ink, 0.7);
    ctx.fillRect(bx - W * 0.055 - i * W * 0.011, y - r * 0.2 + i * r * 0.22, W * 0.007, r * 0.5 - i * r * 0.12);
  }
  ctx.restore();
  void scale;
}

function tabBar(ctx: Ctx, W: number, H: number, p: MockPalette): void {
  const h = H * 0.075;
  ctx.fillStyle = alpha(p.surface, 0.96);
  ctx.fillRect(0, H - h, W, h);
  ctx.fillStyle = alpha(p.ink, 0.06);
  ctx.fillRect(0, H - h, W, 1);
  const labels = ['Home', 'Plans', 'Insights', 'You'];
  labels.forEach((label, i) => {
    const x = W * (0.125 + i * 0.25);
    const y = H - h / 2;
    const active = i === 0;
    ctx.save();
    ctx.strokeStyle = active ? p.accent : alpha(p.ink, 0.4);
    ctx.lineWidth = W * 0.006;
    roundRectPath(ctx, x - W * 0.026, y - h * 0.28, W * 0.052, W * 0.052, W * 0.014);
    ctx.stroke();
    ctx.restore();
    text(ctx, label, x, y + h * 0.26, W * 0.026, active ? 700 : 500, active ? p.accent : alpha(p.ink, 0.45), 'center');
  });
}

function sparkline(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, seed = 1): void {
  const pts: [number, number][] = [];
  const n = 22;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const v = 0.5 + 0.28 * Math.sin(t * 6 + seed) + 0.12 * Math.sin(t * 13 + seed * 2);
    pts.push([x + t * w, y + h - v * h]);
  }
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (const pt of pts) ctx.lineTo(pt[0], pt[1]);
  ctx.strokeStyle = color;
  ctx.lineWidth = w * 0.012;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, alpha(color, 0.35));
  g.addColorStop(1, alpha(color, 0));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.restore();
}

function row(ctx: Ctx, W: number, x: number, y: number, w: number, h: number, p: MockPalette, title: string, sub: string, amount: string, accent: string): void {
  fillRoundRect(ctx, x, y, w, h, w * 0.045, p.surface);
  fillRoundRect(ctx, x + w * 0.045, y + h * 0.26, w * 0.14, h * 0.48, w * 0.04, alpha(accent, 0.18));
  const cx = x + w * 0.115;
  const cy = y + h * 0.5;
  ctx.save();
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(cx, cy, w * 0.028, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  text(ctx, title, x + w * 0.22, y + h * 0.38, w * 0.04, 600, p.ink);
  text(ctx, sub, x + w * 0.22, y + h * 0.64, w * 0.033, 400, p.muted);
  text(ctx, amount, x + w * 0.95, y + h * 0.5, w * 0.04, 700, p.ink, 'right');
}

function finance(ctx: Ctx, W: number, H: number, p: MockPalette, variant = 0): void {
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, W, H);
  statusBar(ctx, W, p, 1);
  if (variant === 1) return financeAccounts(ctx, W, H, p);
  if (variant === 2) return financeInsights(ctx, W, H, p);
  if (variant === 3) return financeDetail(ctx, W, H, p);
  text(ctx, 'Ledger', W * 0.07, H * 0.125, W * 0.052, 700, p.ink);
  text(ctx, 'October', W * 0.07, H * 0.165, W * 0.034, 500, p.muted);

  // balance card
  const cardY = H * 0.2;
  fillRoundRect(ctx, W * 0.06, cardY, W * 0.88, H * 0.24, W * 0.06, p.surface);
  const g = ctx.createLinearGradient(W * 0.06, cardY, W * 0.94, cardY + H * 0.24);
  g.addColorStop(0, alpha(p.accent, 0.28));
  g.addColorStop(1, alpha(p.accent2, 0.1));
  fillRoundRect(ctx, W * 0.06, cardY, W * 0.88, H * 0.24, W * 0.06, g);
  text(ctx, 'Total balance', W * 0.1, cardY + H * 0.045, W * 0.032, 500, alpha(p.ink, 0.7));
  text(ctx, '$24,860.40', W * 0.1, cardY + H * 0.095, W * 0.082, 700, p.ink);
  text(ctx, '+ $1,204 this month', W * 0.1, cardY + H * 0.145, W * 0.033, 600, p.accent2);
  sparkline(ctx, W * 0.1, cardY + H * 0.165, W * 0.8, H * 0.055, p.accent2, 2.1);

  text(ctx, 'Accounts', W * 0.07, H * 0.49, W * 0.04, 700, p.ink);
  row(ctx, W, W * 0.06, H * 0.515, W * 0.88, H * 0.072, p, 'Everyday', '•••• 4417', '$8,240', p.accent);
  row(ctx, W, W * 0.06, H * 0.597, W * 0.88, H * 0.072, p, 'Savings', '4.6% APY', '$14,900', p.accent2);
  row(ctx, W, W * 0.06, H * 0.679, W * 0.88, H * 0.072, p, 'Rent', 'Due in 6 days', '-$1,850', '#ffb020');

  text(ctx, 'Recent', W * 0.07, H * 0.79, W * 0.04, 700, p.ink);
  const items: [string, string, string][] = [
    ['Blue Bottle', 'Today', '-$6.40'],
    ['Spotify', 'Yesterday', '-$11.99'],
    ['Salary', 'Oct 1', '+$4,200'],
  ];
  items.forEach(([t, s, a], i) => {
    const y = H * 0.815 + i * H * 0.048;
    text(ctx, t, W * 0.07, y, W * 0.036, 600, p.ink);
    text(ctx, s, W * 0.07, y + H * 0.022, W * 0.03, 400, p.muted);
    text(ctx, a, W * 0.93, y, W * 0.036, 600, a.startsWith('+') ? p.accent2 : p.ink, 'right');
  });
  tabBar(ctx, W, H, p);
}

/** A second view of the same app: the accounts list, without the balance card. */
function financeAccounts(ctx: Ctx, W: number, H: number, p: MockPalette): void {
  text(ctx, 'Accounts', W * 0.07, H * 0.125, W * 0.058, 700, p.ink);
  text(ctx, '6 linked, 4 shared', W * 0.07, H * 0.165, W * 0.034, 500, p.muted);
  const names: [string, string, string, string][] = [
    ['Everyday', '\u2022\u2022\u2022\u2022 4417', '$8,240', p.accent],
    ['Savings', '4.6% APY', '$14,900', p.accent2],
    ['Rent', 'Due in 6 days', '-$1,850', '#ffb020'],
    ['Joint', 'Shared with Sam', '$3,120', p.accent],
    ['Travel fund', 'Goal $5,000', '$4,410', p.accent2],
    ['Card', '\u2022\u2022\u2022\u2022 9021', '-$412', '#ff7a90'],
  ];
  names.forEach(([t, s, a, c], i) => {
    row(ctx, W, W * 0.06, H * 0.2 + i * H * 0.098, W * 0.88, H * 0.082, p, t, s, a, c);
  });
  text(ctx, 'Total $28,408', W * 0.07, H * 0.82, W * 0.042, 700, p.ink);
  tabBar(ctx, W, H, p);
}

/** A third view: the month in categories, drawn as bars. */
function financeInsights(ctx: Ctx, W: number, H: number, p: MockPalette): void {
  text(ctx, 'October', W * 0.07, H * 0.125, W * 0.058, 700, p.ink);
  text(ctx, 'Spent $3,180 of $4,200', W * 0.07, H * 0.165, W * 0.034, 500, p.muted);
  const cats: [string, number, string][] = [
    ['Rent', 0.92, p.accent],
    ['Groceries', 0.61, p.accent2],
    ['Transport', 0.38, '#ffb020'],
    ['Fun', 0.24, '#ff7a90'],
    ['Bills', 0.18, p.accent],
  ];
  cats.forEach(([label, v, c], i) => {
    const y = H * 0.24 + i * H * 0.088;
    text(ctx, label, W * 0.07, y, W * 0.038, 600, p.ink);
    fillRoundRect(ctx, W * 0.07, y + H * 0.016, W * 0.86, H * 0.022, H * 0.011, alpha(p.ink, 0.07));
    fillRoundRect(ctx, W * 0.07, y + H * 0.016, W * 0.86 * v, H * 0.022, H * 0.011, c);
    text(ctx, `${Math.round(v * 100)}%`, W * 0.93, y, W * 0.034, 700, p.muted, 'right');
  });
  sparkline(ctx, W * 0.07, H * 0.72, W * 0.86, H * 0.1, p.accent2, 4.2);
  text(ctx, 'Twelve months of history', W * 0.07, H * 0.85, W * 0.034, 500, p.muted);
  tabBar(ctx, W, H, p);
}

/** A fourth view: one transaction, opened. */
function financeDetail(ctx: Ctx, W: number, H: number, p: MockPalette): void {
  text(ctx, 'Transaction', W * 0.07, H * 0.125, W * 0.052, 700, p.ink);
  fillRoundRect(ctx, W * 0.06, H * 0.18, W * 0.88, H * 0.2, W * 0.06, p.surface);
  text(ctx, '-$1,850.00', W * 0.5, H * 0.235, W * 0.09, 700, p.ink, 'center');
  text(ctx, 'Rent \u00b7 October', W * 0.5, H * 0.29, W * 0.036, 500, p.muted, 'center');
  fillRoundRect(ctx, W * 0.28, H * 0.315, W * 0.44, H * 0.042, H * 0.021, alpha(p.accent2, 0.2));
  text(ctx, 'Paid', W * 0.5, H * 0.336, W * 0.032, 700, p.accent2, 'center');
  const facts: [string, string][] = [
    ['From', 'Everyday \u2022\u2022\u2022\u2022 4417'],
    ['Date', '1 October, 09:12'],
    ['Category', 'Housing'],
    ['Repeat', 'Every month'],
  ];
  facts.forEach(([k, v], i) => {
    const y = H * 0.44 + i * H * 0.072;
    text(ctx, k, W * 0.07, y, W * 0.033, 500, p.muted);
    text(ctx, v, W * 0.93, y, W * 0.033, 600, p.ink, 'right');
    ctx.fillStyle = alpha(p.ink, 0.07);
    ctx.fillRect(W * 0.07, y + H * 0.03, W * 0.86, 1);
  });
  text(ctx, 'Split with Sam', W * 0.07, H * 0.75, W * 0.038, 600, p.ink);
  text(ctx, 'Sam owes you $925', W * 0.07, H * 0.785, W * 0.033, 400, p.muted);
  tabBar(ctx, W, H, p);
}

function habits(ctx: Ctx, W: number, H: number, p: MockPalette): void {
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, W, H);
  statusBar(ctx, W, p, 1);
  text(ctx, 'Today', W * 0.07, H * 0.12, W * 0.07, 800, p.ink);
  text(ctx, 'Tuesday, 12 December', W * 0.07, H * 0.168, W * 0.034, 500, p.muted);

  // progress ring
  const cx = W * 0.5;
  const cy = H * 0.33;
  const r = W * 0.26;
  ctx.save();
  ctx.lineWidth = W * 0.032;
  ctx.strokeStyle = alpha(p.ink, 0.08);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = p.accent;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 1.42);
  ctx.stroke();
  ctx.restore();
  text(ctx, '4/6', cx, cy - W * 0.02, W * 0.1, 800, p.ink, 'center');
  text(ctx, 'habits done', cx, cy + W * 0.062, W * 0.032, 500, p.muted, 'center');

  const days = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  days.forEach((d, i) => {
    const x = W * 0.09 + i * W * 0.122;
    const y = H * 0.47;
    const done = i < 3;
    fillRoundRect(ctx, x, y, W * 0.096, W * 0.096, W * 0.03, done ? p.accent : alpha(p.ink, 0.06));
    text(ctx, d, x + W * 0.048, y + W * 0.05, W * 0.036, 700, done ? readableInk(p.accent) : p.muted, 'center');
  });

  const items: [string, string, boolean][] = [
    ['Morning walk', '20 min', true],
    ['Read 10 pages', 'Streak 12', true],
    ['No phone before 9', 'Streak 4', false],
    ['Stretch', '5 min', false],
  ];
  items.forEach(([title, sub, done], i) => {
    const y = H * 0.55 + i * H * 0.088;
    fillRoundRect(ctx, W * 0.06, y, W * 0.88, H * 0.074, W * 0.045, p.surface);
    ctx.save();
    ctx.strokeStyle = done ? p.accent : alpha(p.ink, 0.18);
    ctx.lineWidth = W * 0.006;
    ctx.beginPath();
    ctx.arc(W * 0.13, y + H * 0.037, W * 0.026, 0, Math.PI * 2);
    ctx.stroke();
    if (done) {
      ctx.strokeStyle = p.accent;
      ctx.beginPath();
      ctx.moveTo(W * 0.118, y + H * 0.038);
      ctx.lineTo(W * 0.127, y + H * 0.047);
      ctx.lineTo(W * 0.144, y + H * 0.026);
      ctx.stroke();
    }
    ctx.restore();
    text(ctx, title, W * 0.19, y + H * 0.03, W * 0.04, 600, done ? alpha(p.ink, 0.55) : p.ink);
    text(ctx, sub, W * 0.19, y + H * 0.052, W * 0.03, 400, p.muted);
  });
  tabBar(ctx, W, H, p);
}

function recipes(ctx: Ctx, W: number, H: number, p: MockPalette): void {
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, W, H);
  statusBar(ctx, W, p, 1);
  text(ctx, 'Cook', W * 0.07, H * 0.12, W * 0.07, 800, p.ink);
  fillRoundRect(ctx, W * 0.06, H * 0.16, W * 0.88, H * 0.06, W * 0.03, p.surface);
  text(ctx, 'Search 1,200 recipes', W * 0.1, H * 0.19, W * 0.033, 500, p.muted);

  const chips = ['All', 'Quick', 'Vegan', 'Baking'];
  let cx = W * 0.06;
  chips.forEach((c, i) => {
    ctx.font = `600 ${W * 0.032}px "Inter", sans-serif`;
    const w = ctx.measureText(c).width + W * 0.06;
    fillRoundRect(ctx, cx, H * 0.245, w, H * 0.038, H * 0.019, i === 0 ? p.ink : p.surface);
    text(ctx, c, cx + w / 2, H * 0.264, W * 0.032, 600, i === 0 ? readableInk(p.ink) : p.muted, 'center');
    cx += w + W * 0.024;
  });

  const cards: [string, string, string][] = [
    ['Lemon pasta', '18 min · easy', p.accent],
    ['Miso greens', '12 min · vegan', p.accent2],
    ['Olive oil cake', '50 min · baking', '#e0a458'],
    ['Cold noodles', '15 min · quick', '#5b8def'],
  ];
  cards.forEach(([title, sub, color], i) => {
    const col = i % 2;
    const rowI = Math.floor(i / 2);
    const x = W * 0.06 + col * W * 0.455;
    const y = H * 0.31 + rowI * H * 0.235;
    const cw = W * 0.43;
    const ch = H * 0.21;
    fillRoundRect(ctx, x, y, cw, ch, W * 0.045, p.surface);
    const g = ctx.createLinearGradient(x, y, x + cw, y + ch * 0.6);
    g.addColorStop(0, alpha(color, 0.9));
    g.addColorStop(1, alpha(mix(color, '#ffffff', 0.4), 0.85));
    fillRoundRect(ctx, x + cw * 0.04, y + ch * 0.04, cw * 0.92, ch * 0.5, W * 0.035, g);
    text(ctx, title, x + cw * 0.07, y + ch * 0.66, W * 0.036, 700, p.ink);
    text(ctx, sub, x + cw * 0.07, y + ch * 0.82, W * 0.029, 500, p.muted);
  });
  tabBar(ctx, W, H, p);
}

function music(ctx: Ctx, W: number, H: number, p: MockPalette): void {
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, W, H);
  statusBar(ctx, W, p, 1);
  text(ctx, 'Now playing', W * 0.5, H * 0.12, W * 0.032, 600, p.muted, 'center');

  const artY = H * 0.16;
  const artS = W * 0.76;
  const artX = (W - artS) / 2;
  const g = ctx.createLinearGradient(artX, artY, artX + artS, artY + artS);
  g.addColorStop(0, p.accent);
  g.addColorStop(1, p.accent2);
  fillRoundRect(ctx, artX, artY, artS, artS, W * 0.06, g);
  ctx.save();
  ctx.fillStyle = alpha('#ffffff', 0.22);
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.arc(artX + artS * (0.3 + i * 0.11), artY + artS * (0.5 + 0.1 * Math.sin(i)), artS * 0.09, 0, Math.PI * 2);
    ctx.fill();
  }
  starPath(ctx, artX + artS * 0.76, artY + artS * 0.24, artS * 0.08, artS * 0.02, 4, 0.3);
  ctx.fillStyle = alpha('#ffffff', 0.6);
  ctx.fill();
  ctx.restore();

  text(ctx, 'Night Drive', W * 0.5, artY + artS + H * 0.05, W * 0.062, 800, p.ink, 'center');
  text(ctx, 'Kova', W * 0.5, artY + artS + H * 0.085, W * 0.036, 500, p.muted, 'center');

  const barY = artY + artS + H * 0.115;
  fillRoundRect(ctx, W * 0.1, barY, W * 0.8, W * 0.012, W * 0.006, alpha(p.ink, 0.14));
  fillRoundRect(ctx, W * 0.1, barY, W * 0.42, W * 0.012, W * 0.006, p.accent);
  ctx.fillStyle = p.ink;
  ctx.beginPath();
  ctx.arc(W * 0.1 + W * 0.42, barY + W * 0.006, W * 0.016, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, '1:42', W * 0.1, barY + H * 0.03, W * 0.028, 500, p.muted);
  text(ctx, '-2:05', W * 0.9, barY + H * 0.03, W * 0.028, 500, p.muted, 'right');

  const ctrlY = barY + H * 0.085;
  const controls = ['prev', 'play', 'next'];
  controls.forEach((c, i) => {
    const x = W * (0.28 + i * 0.22);
    ctx.save();
    ctx.fillStyle = i === 1 ? p.ink : alpha(p.ink, 0.6);
    if (c === 'play') {
      ctx.beginPath();
      ctx.moveTo(x - W * 0.03, ctrlY - W * 0.04);
      ctx.lineTo(x + W * 0.045, ctrlY);
      ctx.lineTo(x - W * 0.03, ctrlY + W * 0.04);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      if (c === 'prev') {
        ctx.moveTo(x + W * 0.02, ctrlY - W * 0.03);
        ctx.lineTo(x - W * 0.03, ctrlY);
        ctx.lineTo(x + W * 0.02, ctrlY + W * 0.03);
      } else {
        ctx.moveTo(x - W * 0.02, ctrlY - W * 0.03);
        ctx.lineTo(x + W * 0.03, ctrlY);
        ctx.lineTo(x - W * 0.02, ctrlY + W * 0.03);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  });

  text(ctx, 'Up next', W * 0.08, H * 0.815, W * 0.034, 700, p.ink);
  const queue: [string, string][] = [
    ['Slow Motion', 'Ari Son'],
    ['Paper Planes', 'Lo Fi Club'],
  ];
  queue.forEach(([t, s], i) => {
    const y = H * 0.845 + i * H * 0.055;
    fillRoundRect(ctx, W * 0.08, y, W * 0.055, W * 0.055, W * 0.014, alpha(p.accent, 0.35 + i * 0.1));
    text(ctx, t, W * 0.16, y + W * 0.018, W * 0.034, 600, p.ink);
    text(ctx, s, W * 0.16, y + W * 0.042, W * 0.028, 400, p.muted);
  });
  tabBar(ctx, W, H, p);
}

/** Draw a plausible app screen so demos, tests and the gallery need no assets. */
export function drawMockApp(ctx: Ctx, W: number, H: number, kind: MockAppKind = 'finance', variant = 0): void {
  const p = PALETTES[kind];
  switch (kind) {
    case 'finance':
      finance(ctx, W, H, p, variant);
      break;
    case 'habits':
      habits(ctx, W, H, p);
      break;
    case 'recipes':
      recipes(ctx, W, H, p);
      break;
    case 'music':
      music(ctx, W, H, p);
      break;
  }
  void darken;
  void lighten;
}

export const MOCK_APP_KINDS: MockAppKind[] = ['finance', 'habits', 'recipes', 'music'];
