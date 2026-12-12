import { describe, expect, it } from 'vitest';
import { readPixels, type Rgba } from '../src/index.js';

/** A fixture drawn straight into pixels: dark app, tan accent, a status bar. */
function fixture(): Rgba {
  const width = 90;
  const height = 200;
  const data = new Uint8ClampedArray(width * height * 4);
  const put = (x: number, y: number, r: number, g: number, b: number) => {
    const i = (y * width + x) * 4;
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = 255;
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) put(x, y, 8, 8, 10);
  }
  // Status bar glyphs in the top 6 rows, then a gap, then the app.
  for (let x = 6; x < 30; x++) put(x, 3, 240, 240, 235);
  for (let x = 60; x < 84; x++) put(x, 3, 240, 240, 235);
  // A tan button in the app area.
  for (let y = 60; y < 80; y++) for (let x = 20; x < 70; x++) put(x, y, 216, 184, 128);
  return { width, height, data };
}

describe('reading a screenshot from pixels', () => {
  const read = readPixels(fixture());

  it('finds the status bar and leaves the app alone', () => {
    expect(read.crop.top).toBeGreaterThan(0);
    expect(read.crop.top).toBeLessThan(20);
  });

  it('reads the palette off the pixels', () => {
    expect(read.palette.dark).toBe(true);
    expect(read.palette.accent.toLowerCase()).toMatch(/^#d/);
  });

  it('is pure: the same pixels give the same read twice', () => {
    const again = readPixels(fixture());
    expect(again.crop).toEqual(read.crop);
    expect(again.palette).toEqual(read.palette);
  });
});
