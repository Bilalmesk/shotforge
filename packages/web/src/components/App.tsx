import { useEffect, useState } from 'react';
import { useEditor } from '../store';
import ScreenList from './ScreenList';
import Stage from './Stage';
import Inspector from './Inspector';
import ShelfView, { ListingView, ScoreRail } from './ShelfView';
import ArchitectView from './ArchitectView';
import ImportView from './ImportView';
import ErrorBoundary from './ErrorBoundary';
import type { ShelfAnalysis } from '../shelf';
import { downloadBlob } from '../host';

export type Tab = 'theme' | 'copy' | 'screen' | 'export';

export default function App() {
  const editor = useEditor();
  const [tab, setTab] = useState<Tab>('theme');
  const [view, setView] = useState<'design' | 'shelf' | 'listing' | 'deck' | 'import'>(() => {
    // A link can open straight into a view, which is how the demo is shown and
    // how a screenshot of a phone-sized screen is taken without a click.
    const requested = new URLSearchParams(window.location.search).get('view');
    return requested === 'deck' || requested === 'shelf' || requested === 'listing' || requested === 'import' ? requested : 'design';
  });
  const [analysis, setAnalysis] = useState<ShelfAnalysis | null>(null);

  // First visit: fill the canvas with a demo so the app is never a blank page.
  useEffect(() => {
    const first = editor.project.screens[0];
    const forceDemo = new URLSearchParams(window.location.search).get('demo') === 'oncf';
    if (forceDemo || !first?.media) {
      void editor.actions.loadDemoSet();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const mod = event.metaKey || event.ctrlKey;
      if (!mod) return;
      if (event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) editor.actions.redo();
        else editor.actions.undo();
      }
      if (event.key.toLowerCase() === 's') {
        event.preventDefault();
        const blob = new Blob([JSON.stringify(editor.project, null, 2)], { type: 'application/json' });
        downloadBlob(blob, `${editor.project.name.replace(/\s+/g, '-').toLowerCase()}.shotforge.json`);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editor]);

  const importProject = (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const { normalizeProject } = await import('@shotforge/core');
      try {
        editor.actions.replace(normalizeProject(JSON.parse(String(reader.result))));
      } catch {
        window.alert('That file is not a shotforge project.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" />
          shotforge <small>exact store pixels</small>
        </div>
        <input
          className="project-name"
          type="text"
          value={editor.project.name}
          onChange={(e) => editor.actions.setProjectName(e.target.value)}
          aria-label="Project name"
        />
        <div className="view-switch" role="tablist" aria-label="Studio view">
          {(['design', 'shelf', 'listing', 'deck', 'import'] as const).map((v) => (
            <button key={v} role="tab" aria-selected={view === v} className={view === v ? 'active' : ''} onClick={() => setView(v)}>
              {v === 'design' ? 'Design' : v === 'shelf' ? 'Shelf' : v === 'listing' ? 'Listing' : v === 'deck' ? 'Deck' : 'Upload'}
            </button>
          ))}
        </div>
        <div className="spacer" />
        <button className="ghost icon" onClick={editor.actions.undo} disabled={!editor.past.length} title="Undo (Cmd/Ctrl+Z)">
          ↶
        </button>
        <button className="ghost icon" onClick={editor.actions.redo} disabled={!editor.future.length} title="Redo (Shift+Cmd/Ctrl+Z)">
          ↷
        </button>
        <button onClick={() => void editor.actions.loadDemoSet()}>Load demo</button>
        <button className="ghost" onClick={() => void editor.actions.loadDemo()} title="A set that cannot carry a funnel, to show the refusal">
          Weak demo
        </button>
        <label className="ghost" style={{ margin: 0 }}>
          <input
            type="file"
            accept="application/json"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) importProject(file);
              e.currentTarget.value = '';
            }}
          />
          <span className="pill">Open project</span>
        </label>
        <button
          data-primary
          onClick={() => {
            const blob = new Blob([JSON.stringify(editor.project, null, 2)], { type: 'application/json' });
            downloadBlob(blob, `${editor.project.name.replace(/\s+/g, '-').toLowerCase()}.shotforge.json`);
          }}
        >
          Save project
        </button>
        <a className="pill" href={`${import.meta.env.BASE_URL}gallery.html`} style={{ textDecoration: 'none' }}>
          Themes &amp; docs
        </a>
      </header>
      <ErrorBoundary onReset={() => setView('design')}>
      {view === 'design' ? (
        <main className="work">
          <ScreenList editor={editor} />
          <Stage editor={editor} onTab={setTab} />
          <Inspector editor={editor} tab={tab} setTab={setTab} />
        </main>
      ) : view === 'shelf' ? (
        <main className="work single">
          <ShelfView editor={editor} onAnalysis={setAnalysis} />
        </main>
      ) : view === 'listing' ? (
        <main className="work single">
          <ListingView editor={editor} />
        </main>
      ) : view === 'deck' ? (
        <main className="work single">
          <ArchitectView editor={editor} />
        </main>
      ) : (
        <main className="work single">
          <ImportView editor={editor} onDone={() => setView('design')} />
        </main>
      )}
      </ErrorBoundary>
      <ScoreRail analysis={analysis} />
    </div>
  );
}
