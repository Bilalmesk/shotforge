import { useState } from 'react';
import type { Editor } from '../store';

const SUGGESTED: [string, string][] = [
  ['es', 'Español'],
  ['de', 'Deutsch'],
  ['fr', 'Français'],
  ['pt', 'Português'],
  ['ja', '日本語'],
  ['ar', 'العربية'],
];

export default function CopyPanel({ editor }: { editor: Editor }) {
  const { project, selected, locale, actions } = editor;
  const screen = project.screens[selected];
  const [newCode, setNewCode] = useState('');
  if (!screen) return null;
  const copy = screen.copy[locale];
  const fallbackCopy = screen.copy[project.defaultLocale];
  const shown = copy ?? fallbackCopy ?? { headline: '' };

  const field = (key: 'headline' | 'subhead' | 'badge') => (
    <div>
      <label htmlFor={key}>
        {key === 'headline' ? 'Headline' : key === 'subhead' ? 'Support line' : 'Badge (optional)'}
      </label>
      <textarea
        id={key}
        rows={key === 'headline' ? 3 : 2}
        value={shown[key] ?? ''}
        onChange={(e) => actions.setCopy(selected, locale, { [key]: e.target.value })}
        placeholder={key === 'headline' ? 'Say it in one line' : key === 'subhead' ? 'One short line under it' : 'New'}
      />
      <div className="hint">{(shown[key] ?? '').length} characters</div>
    </div>
  );

  return (
    <div className="tab-body">
      <div className="group">
        <h3>Language</h3>
        <div className="locale-tabs">
          {project.locales.map((l) => (
            <button key={l.code} className={`chip ${l.code === locale ? 'active' : ''}`} onClick={() => actions.setLocale(l.code)}>
              {l.label}
            </button>
          ))}
        </div>
        {!copy && (
          <p className="hint">
            <span className="pill warn">Not translated</span> Showing {project.defaultLocale}. Typing here creates the {locale} version.
          </p>
        )}
      </div>

      <div className="group">{field('headline')}</div>
      <div className="group">{field('subhead')}</div>
      <div className="group">{field('badge')}</div>

      <div className="group">
        <h3>Add a language</h3>
        <div className="row">
          <select value={newCode} onChange={(e) => setNewCode(e.target.value)} className="grow">
            <option value="">Choose a language</option>
            {SUGGESTED.filter(([code]) => !project.locales.some((l) => l.code === code)).map(([code, label]) => (
              <option key={code} value={code}>
                {label} ({code})
              </option>
            ))}
          </select>
          <button
            disabled={!newCode}
            onClick={() => {
              const found = SUGGESTED.find(([code]) => code === newCode);
              if (found) actions.addLocale(found[0], found[1]);
              setNewCode('');
            }}
          >
            Add
          </button>
        </div>
        <p className="hint">Every export renders the copy for its language. Missing translations fall back to {project.defaultLocale}.</p>
      </div>

      <div className="group">
        <h3>App identity</h3>
        <div>
          <label htmlFor="appname">App name</label>
          <input id="appname" type="text" value={project.app.name} onChange={(e) => actions.setAppName(e.target.value)} />
        </div>
        <div>
          <label htmlFor="tagline">Tagline (feature graphic)</label>
          <input
            id="tagline"
            type="text"
            value={project.app.tagline ?? ''}
            onChange={(e) => actions.setAppTagline(e.target.value)}
            placeholder="What the app does, in six words"
          />
        </div>
      </div>
    </div>
  );
}
