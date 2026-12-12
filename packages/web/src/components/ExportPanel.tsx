import { useMemo, useState } from 'react';
import { STORE_TARGETS, planExports, summarizeJobs } from '@shotforge/core';
import type { Editor } from '../store';
import { downloadBlob, exportZip, paintInto } from '../host';
import { useRef } from 'react';

export default function ExportPanel({ editor }: { editor: Editor }) {
  const { project, locale } = editor;
  const [targets, setTargets] = useState<string[]>(
    STORE_TARGETS.filter((t) => t.required || t.store === 'appstore').map((t) => t.id),
  );
  const [locales, setLocales] = useState<string[]>([project.defaultLocale]);
  const [format, setFormat] = useState<'jpg' | 'png'>('jpg');
  const [progress, setProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  // What actually left the browser. Export used to be silent: the file
  // downloaded and the interface said nothing, so nobody could tell whether
  // the click had worked.
  const [sent, setSent] = useState<{ name: string; bytes: number } | null>(null);
  const singleRef = useRef<HTMLCanvasElement>(null);

  const jobs = useMemo(() => planExports(project, { targets, locales, format }), [project, targets, locales, format]);
  const summary = summarizeJobs(jobs);

  const toggle = (list: string[], value: string) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

  const runExport = async () => {
    setProgress({ done: 0, total: jobs.length, label: 'Starting' });
    try {
      const { blob, count } = await exportZip(project, {
        targets,
        locales,
        format,
        onProgress: (done, total, label) => setProgress({ done, total, label }),
      });
      const name = `${project.name.replace(/\s+/g, '-').toLowerCase()}-${count}-screenshots.zip`;
      downloadBlob(blob, name);
      setSent({ name, bytes: blob.size });
    } finally {
      setProgress(null);
    }
  };

  const exportCurrent = async () => {
    if (!singleRef.current) return;
    const screen = project.screens[editor.selected];
    if (!screen) return;
    await paintInto(singleRef.current, { project, screen, target: editor.target, locale, index: editor.selected });
    const canvas = singleRef.current;
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, format === 'png' ? 'image/png' : 'image/jpeg', 0.95));
    if (blob) {
      const name = `screen-${editor.selected + 1}-${editor.target.width}x${editor.target.height}.${format}`;
      downloadBlob(blob, name);
      setSent({ name, bytes: blob.size });
    }
  };

  return (
    <div className="tab-body">
      <div className="group">
        <h3>Store sizes</h3>
        <div className="target-list">
          {STORE_TARGETS.filter((t) => t.store !== 'universal').map((t) => (
            <label key={t.id} className="target">
              <input type="checkbox" checked={targets.includes(t.id)} onChange={() => setTargets(toggle(targets, t.id))} />
              <span className="name">{t.label}</span>
              <span className="meta">
                {t.width}x{t.height}
              </span>
            </label>
          ))}
        </div>
        <p className="hint">Apple requires one iPhone with Dynamic Island and the iPad size if the app runs on iPad. Play needs the feature graphic to publish.</p>
      </div>

      <div className="group">
        <h3>Languages</h3>
        <div className="locale-tabs">
          {project.locales.map((l) => (
            <button key={l.code} className={`chip ${locales.includes(l.code) ? 'active' : ''}`} onClick={() => setLocales(toggle(locales, l.code))}>
              {l.code}
            </button>
          ))}
        </div>
      </div>

      <div className="group">
        <h3>Format</h3>
        <select value={format} onChange={(e) => setFormat(e.target.value as 'jpg' | 'png')}>
          <option value="jpg">JPEG - no alpha, accepted by both stores</option>
          <option value="png">PNG - check the alpha note</option>
        </select>
        <p className="hint">
          Both stores reject images with an alpha channel. JPEG never carries one, so it is the safe default; a PNG from a canvas
          is fully opaque but still ships an alpha channel.
        </p>
      </div>

      <div className="group">
        <h3>Export</h3>
        <p className="hint">
          {summary.total} images - {project.screens.length} screens x {targets.length} sizes x {locales.length} languages.
        </p>
        {progress && (
          <div className="progress">
            <div style={{ width: `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%` }} />
          </div>
        )}
        <button className="primary" disabled={!summary.total || Boolean(progress)} onClick={() => void runExport()}>
          {progress ? `Rendering ${progress.done}/${progress.total}` : 'Export set as ZIP'}
        </button>
        <button disabled={Boolean(progress)} onClick={() => void exportCurrent()}>
          Export this screen
        </button>
        {sent && (
          <p className="export-sent" role="status">
            Downloaded <b>{sent.name}</b> - {(sent.bytes / 1024).toFixed(0)} KB
          </p>
        )}
        <canvas ref={singleRef} style={{ display: 'none' }} />
      </div>
    </div>
  );
}
