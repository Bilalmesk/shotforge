/** Load the bundled TTFs through the FontFace API so canvas text matches the
 * Node exporter glyph for glyph. */
const FILES: [string, string, string][] = [
  ['Inter-400.ttf', 'Inter', '400'],
  ['Inter-600.ttf', 'Inter', '600'],
  ['Inter-800.ttf', 'Inter', '800'],
  ['SpaceGrotesk-500.ttf', 'Space Grotesk', '500'],
  ['SpaceGrotesk-700.ttf', 'Space Grotesk', '700'],
  ['InstrumentSerif-400.ttf', 'Instrument Serif', '400'],
  ['InstrumentSerif-400-Italic.ttf', 'Instrument Serif', '400'],
  ['ArchivoBlack-400.ttf', 'Archivo Black', '400'],
  ['JetBrainsMono-500.ttf', 'JetBrains Mono', '500'],
  ['JetBrainsMono-700.ttf', 'JetBrains Mono', '700'],
  ['Manrope-600.ttf', 'Manrope', '600'],
  ['Manrope-800.ttf', 'Manrope', '800'],
  ['NotoNaskhArabic-400.ttf', 'Noto Naskh Arabic', '400'],
  ['NotoNaskhArabic-700.ttf', 'Noto Naskh Arabic', '700'],
  ['NotoKufiArabic-400.ttf', 'Noto Kufi Arabic', '400'],
  ['NotoKufiArabic-700.ttf', 'Noto Kufi Arabic', '700'],
  ['Cairo-400.ttf', 'Cairo', '400'],
  ['Cairo-700.ttf', 'Cairo', '700'],
  ['Tajawal-400.ttf', 'Tajawal', '400'],
  ['Tajawal-700.ttf', 'Tajawal', '700'],
  ['ArchivoNarrow-400.ttf', 'Archivo Narrow', '400'],
  ['ArchivoNarrow-700.ttf', 'Archivo Narrow', '700'],
  ['Oswald-400.ttf', 'Oswald', '400'],
  ['Oswald-700.ttf', 'Oswald', '700'],
  ['Caveat-400.ttf', 'Caveat', '400'],
  ['Caveat-700.ttf', 'Caveat', '700'],
];

let loading: Promise<void> | null = null;

export function loadFonts(base = import.meta.env.BASE_URL): Promise<void> {
  if (loading) return loading;
  const jobs = FILES.map(async ([file, family, weight]) => {
    const url = `${base}fonts/${file}`;
    const face = new FontFace(family, `url(${url})`, {
      weight,
      style: file.includes('Italic') ? 'italic' : 'normal',
    });
    try {
      const loaded = await face.load();
      document.fonts.add(loaded);
    } catch (error) {
      console.warn('font failed to load', file, error);
    }
  });
  loading = Promise.all(jobs).then(() => document.fonts.ready).then(() => undefined);
  return loading;
}
