import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { STORE_TARGETS } from '@shotforge/core';
import type { Editor } from '../store';
import { paintInto } from '../host';
import type { Tab } from './App';

export default function Stage({ editor, onTab }: { editor: Editor; onTab: (tab: Tab) => void }) {
  const { project, selected, target, locale, actions } = editor;
  const screen = project.screens[selected];
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [dragging, setDragging] = useState(false);

  // Fit the export canvas inside the stage without relying on object-fit, so
  // the preview always shows the whole screenshot at its true aspect ratio.
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => setBox({ w: el.clientWidth - 36, h: el.clientHeight - 36 });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const fit = (() => {
    const ratio = target.width / target.height;
    const byHeight = { w: box.h * ratio, h: box.h };
    const byWidth = { w: box.w, h: box.w / ratio };
    return byHeight.w <= box.w ? byHeight : byWidth;
  })();

  useEffect(() => {
    if (!canvasRef.current || !screen) return;
    let cancelled = false;
    const run = async () => {
      if (cancelled || !canvasRef.current) return;
      await paintInto(canvasRef.current, { project, screen, target, locale, index: selected });
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [project, screen, target, locale, selected]);

  const dropImage = (file: File) => {
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (screen) actions.setMedia(selected, String(reader.result));
    };
    reader.readAsDataURL(file);
  };

  return (
    <section className="stage">
      <div className="stage-bar">
        <div className="field">
          <label htmlFor="target">Export size</label>
          <select id="target" value={editor.targetId} onChange={(e) => actions.setTarget(e.target.value)}>
            {STORE_TARGETS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label} - {t.width}x{t.height}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="locale">Locale</label>
          <select id="locale" value={locale} onChange={(e) => actions.setLocale(e.target.value)}>
            {project.locales.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
        <span className="stage-meta">
          {target.width} x {target.height} px - screen {selected + 1} of {project.screens.length}
        </span>
      </div>

      <div
        ref={wrapRef}
        className={`canvas-wrap ${dragging ? 'dragover' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files?.[0];
          if (file) dropImage(file);
        }}
        onClick={() => onTab('copy')}
      >
        <canvas
          ref={canvasRef}
          style={{ width: box.w ? `${Math.max(40, fit.w)}px` : undefined, height: box.h ? `${Math.max(40, fit.h)}px` : undefined }}
        />
      </div>

      <div className="stage-foot">
        <span>Drop a screenshot anywhere to use it on this screen.</span>
        <span>
          {project.settings.showFrame ? 'Device frame on' : 'Frame off'} - grain {Math.round(project.settings.grain * 100)}%
        </span>
      </div>
    </section>
  );
}
