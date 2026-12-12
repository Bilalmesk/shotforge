import { useCallback, useMemo, useRef, useState } from 'react';
import { THEMES, createProject, nearestTheme, readPixels, type ScreenshotRead } from '@shotforge/core';
import type { Editor } from '../store';

/**
 * Start a set from screenshots you already have.
 *
 * The pixels are read here in the browser: colours, the crop that takes the
 * status bar and the system nav bar off, and how the screen is laid out. The
 * words are read by OCR, which this page loads on demand; when it cannot load,
 * the card says so instead of guessing at copy.
 */
interface ReadFile {
  id: string;
  name: string;
  media: string;
  read: ScreenshotRead;
  words: string[] | null;
  wordsState: 'reading' | 'done' | 'unavailable';
  wordsNote?: string;
  headline: string;
}

const EMPTY_READ: ScreenshotRead = {
  size: { width: 0, height: 0 },
  crop: { top: 0, bottom: 0, left: 0, right: 0 },
  palette: { background: '#000000', surface: '#111111', ink: '#ffffff', accent: '#888888', accentAlt: '#888888', dark: true },
  density: 0,
  bands: [],
  lines: [],
  phrases: [],
  ocr: 'unavailable',
  notes: [],
};

/**
 * Decode, and nothing else. This is the only environment-specific step: the
 * read itself is pure over pixels, so both the browser and Node hand the same
 * shape to the same function.
 *
 * Orientation is explicit. A phone screenshot carries no EXIF rotation, but a
 * photo does, and letting the browser silently rotate the bitmap would put the
 * crop line in the wrong place on exactly the files people upload by accident.
 */
async function pixelsOf(file: File): Promise<{ width: number; height: number; data: Uint8ClampedArray; image: HTMLImageElement }> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const width = bitmap.width;
  const height = bitmap.height;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  // Natural size, ratio forced to one: no CSS box, no device pixel ratio, so
  // the bitmap read here is the bitmap Node would read.
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close?.();
  const data = ctx.getImageData(0, 0, width, height).data;
  const image = new Image();
  image.src = canvas.toDataURL('image/png');
  await image.decode();
  return { width, height, data, image };
}

/** Crop the system chrome off and hand back a data URL of what is left. */
function cropToDataUrl(image: HTMLImageElement, read: ScreenshotRead): string {
  const w = read.size.width - read.crop.left - read.crop.right;
  const h = read.size.height - read.crop.top - read.crop.bottom;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d')!.drawImage(image, read.crop.left, read.crop.top, w, h, 0, 0, w, h);
  return canvas.toDataURL('image/png');
}

/**
 * OCR, loaded only when someone actually uploads. It comes from a CDN rather
 * than the bundle, so the studio stays small; when it fails to load the caller
 * shows the truth, which is that the words were not read.
 */
async function ocrLines(file: File): Promise<{ words: string[] | null; headline?: string; note?: string }> {
  try {
    const url = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.esm.min.js';
    const mod: any = await import(/* @vite-ignore */ url);
    // The CDN build only carries a default export; reading createWorker off the
    // namespace threw, which is why the browser never read a single word.
    const T: any = mod?.default ?? mod;
    if (typeof T?.createWorker !== 'function') throw new Error('tesseract has no createWorker');
    const worker = await T.createWorker('eng');
    try {
      const { data } = await worker.recognize(file);
      const lines: string[] = String(data?.text ?? '')
        .split('\n')
        .map((l: string) => l.replace(/\s+/g, ' ').trim())
        .filter((l: string) => l.length > 1 && /[a-z]/i.test(l));
      return { words: lines.length ? lines : null, headline: headlineFrom(data) };
    } finally {
      await worker.terminate?.();
    }
  } catch (error) {
    return { words: null, note: 'the OCR engine could not be loaded here, so the words on this screen were not read' };
  }
}

/**
 * Which read line, if any, is the headline.
 *
 * Only one that stands clearly above the rest in height: the poster's own
 * hierarchy is the evidence, and a screenshot with no hierarchy has no
 * headline to copy. Guessing here is worse than leaving it blank, because a
 * wrong headline lands on the poster and has to be noticed and cleared.
 */
export function headlineFrom(data: any): string | undefined {
  const raw = Array.isArray(data?.lines) ? data.lines : [];
  const measured = raw
    .map((line: any) => {
      const text = String(line?.text ?? '').replace(/\s+/g, ' ').trim();
      const height = Number(line?.bbox?.y1 ?? 0) - Number(line?.bbox?.y0 ?? 0);
      const confidence = Number(line?.confidence ?? 0);
      return { text, height, confidence };
    })
    .filter((l: any) => l.height > 0 && l.text.length > 1 && /[a-z]/i.test(l.text) && l.confidence >= 60)
    .sort((a: any, b: any) => b.height - a.height);
  if (measured.length < 2) return undefined;
  const [first, second] = measured;
  // 1.35x is the point where the difference reads as a title over body text
  // rather than as two lines of the same block at slightly different sizes.
  if (first.height < second.height * 1.35) return undefined;
  const words = first.text.split(' ').filter(Boolean);
  if (words.length < 2 || words.length > 12) return undefined;
  return first.text;
}

export default function ImportView({ editor, onDone }: { editor: Editor; onDone: () => void }) {
  const [files, setFiles] = useState<ReadFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  // One selection is one card. The card is created with an id and every later
  // update is a functional set keyed by that id, so a stale array captured
  // before an await cannot append a second, half-built card. No dedupe pass:
  // one write per id needs no second guard to fight with.
  // Two change events can arrive in the same tick, and a state check cannot stop
  // them because neither card has been committed yet. The lock is synchronous.
  const inFlight = useRef(new Set<string>());
  const [errors, setErrors] = useState<string[]>([]);
  const read = useCallback(async (list: File[]) => {
    for (const file of list) {
      const id = `${file.name}-${file.size}-${file.lastModified}`;
      setBusy(true);
      // The input can deliver the same file twice (some pickers set, clear and
      // set again). A card is only created if that id is not already there, and
      // the check happens inside the setter so it sees the real array.
      if (inFlight.current.has(id)) continue;
      inFlight.current.add(id);
      setFiles((all) => [...all, { id, name: file.name, media: '', read: EMPTY_READ, words: null, wordsState: 'reading', headline: '' }]);
      try {
        const { width, height, data, image } = await pixelsOf(file);
        const read = readPixels({ width, height, data });
        const media = cropToDataUrl(image, read);
        const { words, headline: readHeadline, note } = await ocrLines(file);
        setFiles((all) =>
          all.map((x) =>
            x.id === id
              ? { ...x, media, read, words, wordsState: words ? 'done' : 'unavailable', wordsNote: note, headline: readHeadline ?? '' }
              : x,
          ),
        );
      } catch (error) {
        // A file that cannot be decoded is not a screen. Drop its card and say
        // so: a card showing default swatches and "not an image" is worse than
        // no card at all, because it looks like the app failed on real work.
        inFlight.current.delete(id);
        setFiles((all) => all.filter((x) => x.id !== id));
        setErrors((all) => [...all, `${file.name}: ${(error as Error).message || 'could not be read'}`]);
      }
    }
    setBusy(false);
  }, []);

  const onDrop = (event: React.DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const list = Array.from(event.dataTransfer.files).filter((f) => f.type.startsWith('image/'));
    if (list.length) void read(list);
  };

  const theme = useMemo(() => {
    const first = files.find((f) => f.media && f.read.size.width > 0);
    if (!first) return 'aurora';
    return nearestTheme(first.read, THEMES.map((t) => ({ id: t.id, palette: { bg: t.palette.bg, ink: t.palette.ink, accent: t.palette.accent } })));
  }, [files]);

  const useThem = () => {
    const usable = files.filter((f) => f.media);
    if (!usable.length) return;
    const project = createProject({
      name: usable.length === 1 ? 'Imported screenshot' : 'Imported set',
      appName: 'Your app',
      themeId: theme,
      screens: usable.map((f) => ({
        themeId: theme,
        layout: 'hero-top' as const,
        media: { src: f.media },
        copy: { en: { headline: f.headline || f.words?.[0] || '' } },
      })),
    });
    editor.actions.replace(project);
    setFiles([]);
    onDone();
  };

  const anyWords = files.some((f) => f.wordsState === 'unavailable');

  return (
    <div className="import">
      <div
        className={`drop ${dragging ? 'dragging' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => input.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && input.current?.click()}
      >
        <strong>Drop screenshots here</strong>
        <span>or click to choose. PNG or JPG, straight off the phone or the simulator.</span>
        <span className="drop-next">You get a card per screenshot: its palette, the crop that takes the status bar off, and any words it can read. Then press Use these screens.</span>
        <input
          ref={input}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            const input = e.currentTarget;
            const list = Array.from(input.files ?? []);
            // Clearing the value re-fires change with an empty selection, which
            // used to become a second, failed read. Clear first, then read once.
            input.value = '';
            if (list.length) void read(list);
          }}
        />
      </div>

      {files.length > 0 && (
        <>
          <div className="import-bar">
            <span>
              {files.length} screen{files.length === 1 ? '' : 's'} · palette matches the <b>{theme}</b> theme
            </span>
            <button className="primary" onClick={useThem} disabled={busy}>
              Use these screens
            </button>
          </div>
          {errors.length > 0 && (
            <p className="import-note error">
              {errors.length === 1 ? 'One file could not be read: ' : `${errors.length} files could not be read: `}
              {errors.join('; ')}
            </p>
          )}
          {anyWords && (
            <p className="import-note">
              The words on at least one screen were not read, so no copy was written for it. Type the headline yourself, or run
              <code> shotforge import </code> in the CLI or the MCP tool, which uses a local Tesseract and reads the words with their sizes.
            </p>
          )}
          <div className="import-grid">
            {files.map((f, i) => (
              <div className="import-card" key={`${f.name}-${i}`}>
                {f.media ? <img src={f.media} alt={f.name} /> : <div className="import-broken">not an image</div>}
                <div className="import-meta">
                  <div className="swatches">
                    <span style={{ background: f.read.palette.background }} title={`background ${f.read.palette.background}`} />
                    <span style={{ background: f.read.palette.surface }} title={`surface ${f.read.palette.surface}`} />
                    <span style={{ background: f.read.palette.accent }} title={`accent ${f.read.palette.accent}`} />
                    <span style={{ background: f.read.palette.ink }} title={`ink ${f.read.palette.ink}`} />
                  </div>
                  <p className="import-crop">
                    cropped {f.read.crop.top}px top, {f.read.crop.bottom}px bottom
                  </p>
                  {f.read.notes.map((n) => (
                    <p className="import-crop" key={n}>
                      {n}
                    </p>
                  ))}
                  {f.wordsState === 'done' && (
                    <p className="import-crop">
                      headline: {f.headline ? <b>{f.headline}</b> : <em>none clear, tap a line below</em>}
                    </p>
                  )}
                  {f.wordsState === 'reading' && <p className="import-crop">reading the words…</p>}
                  {f.wordsState === 'unavailable' && <p className="import-crop">{f.wordsNote ?? 'no words read'}</p>}
                  {f.words && f.words.length > 0 && (
                    <div className="chips">
                      {f.words.slice(0, 8).map((w) => (
                        <button
                          key={w}
                          className={f.headline === w ? 'chip active' : 'chip'}
                          onClick={() => setFiles((all) => all.map((x) => (x === f ? { ...x, headline: w } : x)))}
                          title="Use this line, exactly as it appears on your screen"
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
