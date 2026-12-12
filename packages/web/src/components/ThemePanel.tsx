import { useEffect, useRef } from 'react';
import { LAYOUT_LABELS, THEMES, getTheme } from '@shotforge/core';
import type { Editor } from '../store';
import { paintThumb } from '../host';

function ThemeCard({ editor, themeId }: { editor: Editor; themeId: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const screen = editor.project.screens[editor.selected];
  const theme = getTheme(themeId);
  const active = (screen?.themeId ?? editor.project.themeId) === themeId;

  useEffect(() => {
    if (!ref.current || !screen) return;
    let cancelled = false;
    const run = async () => {
      if (cancelled || !ref.current) return;
      await paintThumb(
        ref.current,
        {
          project: { ...editor.project, themeId },
          screen: { ...screen, themeId: undefined },
          target: editor.target,
          locale: editor.locale,
          index: editor.selected,
        },
        116,
      );
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [editor.project, editor.target, editor.locale, editor.selected, themeId, screen]);

  return (
    <button
      className={`theme-card ${active ? 'active' : ''}`}
      onClick={() => editor.actions.setScreenTheme(editor.selected, themeId)}
      title={theme.mood}
    >
      <canvas ref={ref} />
      <span>{theme.name}</span>
    </button>
  );
}

export default function ThemePanel({ editor }: { editor: Editor }) {
  const screen = editor.project.screens[editor.selected];
  const current = getTheme(screen?.themeId ?? editor.project.themeId);
  return (
    <div className="tab-body">
      <div className="group">
        <h3>Theme for this screen</h3>
        <p className="theme-mood">
          <strong>{current.name}</strong> - {current.mood}
        </p>
        <div className="theme-grid">
          {THEMES.map((theme) => (
            <ThemeCard key={theme.id} editor={editor} themeId={theme.id} />
          ))}
        </div>
      </div>
      <div className="group">
        <h3>Layout</h3>
        <p className="hint">{LAYOUT_LABELS[current.layout]}</p>
        <button
          className="ghost"
          onClick={() => {
            // Clearing both overrides is what "theme default" means. Re-applying
            // the current theme id left the per-screen overrides in place, so the
            // button looked dead.
            editor.actions.setScreenTheme(editor.selected, undefined);
            editor.actions.setScreenLayout(editor.selected, undefined);
          }}
        >
          Reset this screen to the theme default
        </button>
      </div>
      <div className="group">
        <h3>Set the theme for every screen</h3>
        <select value={editor.project.themeId} onChange={(e) => editor.actions.setTheme(e.target.value)}>
          {THEMES.map((theme) => (
            <option key={theme.id} value={theme.id}>
              {theme.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
