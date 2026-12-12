import { useEffect, useRef, useState } from 'react';
import type { Editor } from '../store';
import { paintThumb } from '../host';

function Thumb({ editor, index }: { editor: Editor; index: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const screen = editor.project.screens[index];
  useEffect(() => {
    if (!ref.current || !screen) return;
    let cancelled = false;
    const run = async () => {
      if (cancelled) return;
      await paintThumb(ref.current!, {
        project: editor.project,
        screen,
        target: editor.target,
        locale: editor.locale,
        index,
      });
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [editor.project, editor.target, editor.locale, index, screen]);

  if (!screen) return null;
  return <canvas ref={ref} />;
}

export default function ScreenList({ editor }: { editor: Editor }) {
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const { project, selected, actions } = editor;

  return (
    <aside className="screens">
      <div className="screens-head">
        <span>{project.screens.length} screens</span>
        <button className="icon" onClick={actions.addScreen} title="Add a screen">
          +
        </button>
      </div>
      <div className="screens-list">
        {project.screens.map((screen, index) => (
          <div
            key={screen.id}
            className={`thumb ${index === selected ? 'active' : ''} ${dragIndex === index ? 'dragging' : ''} ${overIndex === index ? 'drop-target' : ''}`}
            draggable
            onDragStart={() => setDragIndex(index)}
            onDragEnd={() => {
              setDragIndex(null);
              setOverIndex(null);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setOverIndex(index);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (dragIndex !== null && dragIndex !== index) actions.moveScreen(dragIndex, index);
              setDragIndex(null);
              setOverIndex(null);
            }}
            onClick={() => actions.select(index)}
          >
            <Thumb editor={editor} index={index} />
            <span className="thumb-index">{index + 1}</span>
            <div className="thumb-actions">
              <button
                title="Duplicate"
                onClick={(e) => {
                  e.stopPropagation();
                  actions.duplicateScreen(index);
                }}
              >
                ⧉
              </button>
              <button
                title="Delete"
                onClick={(e) => {
                  e.stopPropagation();
                  actions.removeScreen(index);
                }}
              >
                ×
              </button>
            </div>
          </div>
        ))}
        <button className="ghost" onClick={actions.addScreen}>
          + Add screen
        </button>
      </div>
    </aside>
  );
}
