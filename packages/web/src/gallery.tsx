import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { STORE_TARGETS, THEMES, LAYOUT_LABELS } from '@shotforge/core';
import { loadFonts } from './fonts';
import './styles.css';

interface Manifest {
  themes: { id: string; name: string; mood: string; tags: string[]; layout: string; image: string }[];
  sets: { theme: string; name: string; images: string[] }[];
  hero: string;
  featureGraphic: string;
  targets: { id: string; label: string; width: number; height: number; store: string; source: string }[];
}

const base = import.meta.env.BASE_URL;

const MCP_EXAMPLE = `# start the server (stdio), then point any MCP client at it
npx shotforge-mcp

# the tools it exposes
list_themes            list_store_targets      create_project
add_screen             set_screen_copy         set_theme
import_screenshot      render_screen           export_set
validate_project`;

function App() {
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    fetch(`${base}gallery/manifest.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('no manifest'))))
      .then(setManifest)
      .catch(() => setMissing(true));
  }, []);

  return (
    <div className="doc">
      <nav className="doc-nav">
        <div className="brand">
          <span className="brand-mark" />
          shotforge <small>exact store pixels</small>
        </div>
        <div className="spacer" />
        <a href={`${base}`}>Open the editor</a>
        <a href="https://github.com/Bilalmesk/shotforge">GitHub</a>
      </nav>

      <header className="doc-hero">
        <div>
          <h1>Screenshots that ship at the size the store asks for.</h1>
          <p>
            shotforge is a local-first editor for App Store and Google Play screenshots. Thirty-nine designed themes, twenty
            layouts, real per-language copy, and exports painted at the exact store pixel size - never a scaled preview.
          </p>
          <div className="row">
            <a className="pill" href={`${base}`} style={{ textDecoration: 'none', padding: '8px 14px' }}>
              Open the editor
            </a>
            <span className="hint">No account, no upload. Everything runs in your browser.</span>
          </div>
        </div>
        {manifest?.hero ? <img src={`${base}${manifest.hero}`} alt="An App Store screenshot rendered by shotforge" /> : null}
      </header>

      {missing && (
        <p className="hint">
          The example renders are not built yet. Run <code>npm run examples</code> to generate them, or open the editor and
          export your own.
        </p>
      )}

      {manifest && (
        <>
          <h2>Every theme, rendered</h2>
          <p className="lede">
            Each card below is a real export at 1080 x 1920, painted by the same renderer the editor and the MCP server use.
            The screenshots inside the phones are generated mock apps, so the repository ships no third-party assets.
          </p>
          <div className="doc-grid">
            {manifest.themes.map((theme) => (
              <div className="doc-card" key={theme.id}>
                <img src={`${base}${theme.image}`} alt={`${theme.name} theme`} loading="lazy" />
                <div className="body">
                  <h3>{theme.name}</h3>
                  <p>{theme.mood}</p>
                </div>
              </div>
            ))}
          </div>

          <h2>Full sets</h2>
          <p className="lede">Four screens in one theme, each one a different layout role: hook, proof, detail, close.</p>
          <div className="doc-sets">
            {manifest.sets.map((set) => (
              <div className="doc-set" key={set.theme}>
                <h3>{set.name}</h3>
                <div className="strip">
                  {set.images.map((src) => (
                    <img key={src} src={`${base}${src}`} alt={`${set.name} screen`} loading="lazy" />
                  ))}
                </div>
              </div>
            ))}
          </div>

          <h2>What it exports</h2>
          <p className="lede">
            Sizes are checked against the stores' own documentation. Apple wants at least one iPhone with Dynamic Island and the
            iPad size when the app runs on iPad; Play needs a feature graphic to publish and asks for 9:16 at 1080x1920 when it
            promotes an app.
          </p>
          <table>
            <thead>
              <tr>
                <th>Target</th>
                <th>Pixels</th>
                <th>Store</th>
                <th>Source</th>
              </tr>
            </thead>
            <tbody>
              {STORE_TARGETS.filter((t) => t.store !== 'universal').map((t) => (
                <tr key={t.id}>
                  <td>{t.label}</td>
                  <td>
                    {t.width} x {t.height}
                  </td>
                  <td>{t.store === 'appstore' ? 'App Store' : 'Google Play'}</td>
                  <td>
                    <a href={t.source} target="_blank" rel="noreferrer">
                      docs
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <h2>Drive it from an agent</h2>
          <p className="lede">
            The MCP server runs the same core as the editor, so an agent can build a set without touching the UI: pick a theme,
            add screens, set copy per language, render, export.
          </p>
          <pre>{MCP_EXAMPLE}</pre>

          <h2>The layouts</h2>
          <p className="lede">Twelve compositions, not twelve recolours. A theme picks one and tunes palette, type and decoration.</p>
          <div className="doc-grid">
            {THEMES.slice(0, 12).map((theme) => (
              <div className="doc-card" key={theme.id}>
                <div className="body">
                  <h3>{LAYOUT_LABELS[theme.layout]}</h3>
                  <p>{theme.name}</p>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <footer className="doc-footer">
        shotforge - MIT licensed. Store sizes verified against Apple's screenshot specifications and Google Play's preview asset
        requirements on 12 December 2026.
      </footer>
    </div>
  );
}

createRoot(document.getElementById('root') as HTMLElement).render(<App />);
loadFonts().catch(() => undefined);
