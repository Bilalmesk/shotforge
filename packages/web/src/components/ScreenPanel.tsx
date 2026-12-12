import { LAYOUTS, LAYOUT_LABELS, STYLES, THEMES, type LayoutId, type StyleId } from '@shotforge/core';
import type { Editor } from '../store';

export default function ScreenPanel({ editor }: { editor: Editor }) {
  const { project, selected, actions } = editor;
  const screen = project.screens[selected];
  if (!screen) return null;
  const media = screen.media ?? {};
  const layoutIds = Object.keys(LAYOUTS) as LayoutId[];

  const importImage = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => actions.setMedia(selected, String(reader.result));
    reader.readAsDataURL(file);
  };

  return (
    <div className="tab-body">
      <div className="group">
        <h3>Writing style</h3>
        <div>
          <label htmlFor="style">This screen</label>
          <select
            id="style"
            value={screen.style ?? ''}
            onChange={(e) => actions.setStyle((e.target.value || undefined) as StyleId | undefined, selected)}
          >
            <option value="">Use the project style</option>
            {STYLES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label} - {s.latin} / {s.arabic}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="projstyle">Whole project</label>
          <select
            id="projstyle"
            value={project.style ?? ''}
            onChange={(e) => actions.setStyle((e.target.value || undefined) as StyleId | undefined)}
          >
            <option value="">Theme's own voice</option>
            {STYLES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label} - {s.latin} / {s.arabic}
              </option>
            ))}
          </select>
        </div>
        <p className="hint">Each style pairs a Latin family with an Arabic one, so Arabic copy keeps the same voice.</p>
      </div>

      {screen.layers?.length ? (
        <div className="group">
          <h3>Composed scene</h3>
          <p className="hint">
            <span className="pill">{screen.layers.length} layers</span> Built through the MCP server, so it replaces the
            preset layout. Edit the layers there, or clear them to go back to a layout.
          </p>
          <ul className="layer-list">
            {screen.layers.map((layer, i) => (
              <li key={layer.id ?? i}>
                <span className="mono">{layer.kind}</span> {layer.text ?? layer.src ? String(layer.text ?? '').slice(0, 28) : ''}
              </li>
            ))}
          </ul>
          <button className="ghost" onClick={() => actions.clearLayers(selected)}>
            Clear layers and use the layout
          </button>
        </div>
      ) : null}

      <div className="group">
        <h3>Screenshot</h3>
        <label className="drop-zone" style={{ cursor: 'pointer' }}>
          <input
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) importImage(file);
              e.currentTarget.value = '';
            }}
          />
          {media.src ? 'Replace image' : 'Drop or choose a screenshot'}
        </label>
        {media.src && (
          <button className="ghost" onClick={() => actions.setMedia(selected, undefined)}>
            Remove image
          </button>
        )}
        <div>
          <label htmlFor="fit">Fit</label>
          <select
            id="fit"
            value={media.fit ?? 'cover'}
            onChange={(e) =>
              actions.updateScreen(selected, (s) => ({ ...s, media: { ...(s.media ?? {}), fit: e.target.value as 'cover' | 'contain' } }))
            }
          >
            <option value="cover">Fill the screen</option>
            <option value="contain">Fit inside</option>
          </select>
        </div>
        <div>
          <label htmlFor="zoom">Zoom</label>
          <div className="slider">
            <input
              id="zoom"
              type="range"
              min={1}
              max={1.6}
              step={0.01}
              value={media.zoom ?? 1}
              onChange={(e) => actions.updateScreen(selected, (s) => ({ ...s, media: { ...(s.media ?? {}), zoom: Number(e.target.value) } }))}
            />
            <span className="hint">{Math.round((media.zoom ?? 1) * 100)}%</span>
          </div>
        </div>
        <div>
          <label htmlFor="offset">Vertical offset</label>
          <div className="slider">
            <input
              id="offset"
              type="range"
              min={-0.4}
              max={0.4}
              step={0.01}
              value={media.offsetY ?? 0}
              onChange={(e) => actions.updateScreen(selected, (s) => ({ ...s, media: { ...(s.media ?? {}), offsetY: Number(e.target.value) } }))}
            />
            <span className="hint">{Math.round((media.offsetY ?? 0) * 100)}%</span>
          </div>
        </div>
      </div>

      <div className="group">
        <h3>This screen only</h3>
        <div>
          <label htmlFor="layout">Layout override</label>
          <select
            id="layout"
            value={screen.layout ?? ''}
            onChange={(e) => actions.setScreenLayout(selected, (e.target.value || undefined) as LayoutId | undefined)}
          >
            <option value="">Use the theme layout</option>
            {layoutIds.map((id) => (
              <option key={id} value={id}>
                {LAYOUT_LABELS[id]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="screen-theme">Theme override</label>
          <select id="screen-theme" value={screen.themeId ?? ''} onChange={(e) => actions.setScreenTheme(selected, e.target.value || undefined)}>
            <option value="">Use the set theme ({THEMES.find((t) => t.id === project.themeId)?.name})</option>
            {THEMES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="group">
        <h3>Project finish</h3>
        <div className="row">
          <label className="grow" htmlFor="frame">
            Device frame
          </label>
          <input
            id="frame"
            type="checkbox"
            checked={project.settings.showFrame}
            onChange={(e) => actions.setFrame(e.target.checked)}
            style={{ width: 'auto' }}
          />
        </div>
        <div className="row">
          <label className="grow" htmlFor="numbering">
            Screen numbering
          </label>
          <input
            id="numbering"
            type="checkbox"
            checked={project.settings.numbering}
            onChange={(e) => actions.setNumbering(e.target.checked)}
            style={{ width: 'auto' }}
          />
        </div>
        <div>
          <label htmlFor="grain">Film grain</label>
          <div className="slider">
            <input
              id="grain"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={project.settings.grain}
              onChange={(e) => actions.setGrain(Number(e.target.value))}
            />
            <span className="hint">{Math.round(project.settings.grain * 100)}%</span>
          </div>
        </div>
      </div>
    </div>
  );
}
