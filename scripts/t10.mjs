import { importScreenshots } from '../packages/agent/src/import.ts';
const r = await importScreenshots(['/downloads/1002920735-e2a40137-dbb72dd5.jpg'], { app: 'ONCF Live' });
const s = r.screens[0];
console.log('size', s.read.size, 'crop', s.read.crop);
console.log('palette', s.read.palette);
console.log('bands', s.read.bands.length, 'density', s.read.density.toFixed(3));
console.log('notes', r.notes);
console.log('phrases', JSON.stringify(s.read.phrases));
console.log('lines', s.read.lines.slice(0,6).map(l=>`${l.height}px ${l.text}`));
