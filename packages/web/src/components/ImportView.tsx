import { useCallback, useMemo, useRef, useState } from 'react';
import { THEMES, createProject, nearestTheme, readPixels, type ScreenshotRead } from '@shotforge/core';
import { useEditor } from '../store';

/**
 * Start a set from screenshots you already have.
 *
 * The pixels are read here in the browser: colours, the crop that takes the
 * status bar and the system nav bar off, and how the screen is laid out. The
 * words are read by OCR, which this page loads on demand; when it cannot load,
 * the card says so instead of guessing at copy.
 */
interface ReadFile {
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

async function pixelsOf(file: File): Promise<{ width: number; height: number; data: Uint8ClampedArray; image: HTMLImageElement }> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(image, 0, 0);
    return { width: canvas.width, height: canvas.height, data: ctx.getImageData(0, 0, canvas.width, canvas.height).data, image };
  } finally {
    URL.revokeObjectURL(url);
  }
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
async function ocrLines(file: File): Promise<{ words: string[] | null; note?: string }> {
  try {
    const url = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.esm.min.js';
    const mod: any = await import(/* @vite-ignore */ url);
    const worker = await mod.createWorker('eng');
    try {
      const { data } = await worker.recognize(file);
      const lines = String(data?.text ?? '')
        .split('\n')
        .map((l: string) => l.replace(/\s+/g, ' ').trim())
        .filter((l: string) => l.length > 1 && /[a-z]/i.test(l));
      return { words: lines.length ? lines : null };
    } finally {
      await worker.terminate?.();
    }
  } catch (error) {
    return { words: null, note: 'the OCR engine could not be loaded here, so the words on this screen were not read' };
  }
}

export default function ImportView({ onDone }: { onDone: () => void }) {
  const editor = useEditor();
  const [files, setFiles] = useState<ReadFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const read = useCallback(async (list: File[]) => {
    if (!list.length) return;
    setBusy(true);
    const next: ReadFile[] = [];
    for (const file of list) {
      try {
        const { width, height, data, image } = await pixelsOf(file);
        const read = readPixels({ width, height, data });
        const media = cropToDataUrl(image, read);
        const entry: ReadFile = { name: file.name, media, read, words: null, wordsState: 'reading', headline: '' };
        next.push(entry);
        setFiles((f) => [...f, entry]);
        const { words, note } = await ocrLines(file);
        const updated: ReadFile = { ...entry, words, wordsState: words ? 'done' : 'unavailable', wordsNote: note };
        next[next.length - 1] = updated;
        setFiles((f) => f.map((x) => (x === entry ? updated : x)));
      } catch (error) {
        // Show what failed instead of taking the whole app down with it.
        setFiles((f) => [...f, { name: file.name, media: '', read: EMPTY_READ, words: null, wordsState: 'unavailable', wordsNote: 'this file could not be read as an image', headline: '' }]);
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
    const first = files.find((f) => f.read);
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
