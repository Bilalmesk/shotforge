import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { writeFile } from 'node:fs/promises';
GlobalFonts.registerFromPath('/tmp/ar/NotoNaskhArabic-700.ttf', 'Noto Naskh Arabic');
GlobalFonts.registerFromPath('/tmp/ar/Cairo-700.ttf', 'Cairo');
const c = createCanvas(900, 460);
const x = c.getContext('2d');
x.fillStyle = '#fff'; x.fillRect(0,0,900,460);
x.fillStyle = '#111';
const rows = [
  ['Noto Naskh Arabic', 'المغرب 07:28', 64],
  ['Noto Naskh Arabic', 'بسم الله الرحمن الرحيم', 54],
  ['Cairo', 'محطة القطار الساعة 07:28', 48],
  ['Cairo', 'شكرا لك', 64],
];
let y = 90;
for (const [fam, text, size] of rows) {
  x.font = `700 ${size}px "${fam}"`;
  x.direction = 'rtl';
  x.textAlign = 'right';
  x.fillText(text, 860, y);
  y += size + 40;
}
await writeFile('/tmp/ar/shaping.png', c.encodeSync('png'));
console.log('ok');
