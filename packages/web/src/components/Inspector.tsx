import type { Editor } from '../store';
import type { Tab } from './App';
import ThemePanel from './ThemePanel';
import CopyPanel from './CopyPanel';
import ScreenPanel from './ScreenPanel';
import ExportPanel from './ExportPanel';

const TABS: [Tab, string][] = [
  ['theme', 'Theme'],
  ['copy', 'Copy'],
  ['screen', 'Screen'],
  ['export', 'Export'],
];

export default function Inspector({ editor, tab, setTab }: { editor: Editor; tab: Tab; setTab: (t: Tab) => void }) {
  return (
    <aside className="inspector">
      <div className="tabs">
        {TABS.map(([id, label]) => (
          <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'theme' && <ThemePanel editor={editor} />}
      {tab === 'copy' && <CopyPanel editor={editor} />}
      {tab === 'screen' && <ScreenPanel editor={editor} />}
      {tab === 'export' && <ExportPanel editor={editor} />}
    </aside>
  );
}
