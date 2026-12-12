import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addScreen,
  createProject,
  demoProject,
  duplicateScreen,
  moveScreen,
  normalizeProject,
  removeScreen,
  setCopy,
  type Copy,
  type LayoutId,
  type Project,
  type StyleId,
  type Screen,
  type StoreTarget,
  TARGETS_BY_ID,
} from '@shotforge/core';
import { mockScreenDataUrl } from './host';

const STORAGE_KEY = 'shotforge.project.v1';
const MAX_HISTORY = 50;

export interface EditorState {
  project: Project;
  selected: number;
  targetId: string;
  locale: string;
  past: Project[];
  future: Project[];
}

function initial(): EditorState {
  let project: Project | null = null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) project = normalizeProject(JSON.parse(raw));
  } catch {
    project = null;
  }
  if (!project) project = createProject({ name: 'My screenshot set', appName: 'Your app' });
  return { project, selected: 0, targetId: 'appstore-iphone-6.9', locale: project.defaultLocale, past: [], future: [] };
}

export function useEditor() {
  const [state, setState] = useState<EditorState>(initial);
  const saveTimer = useRef<number | undefined>(undefined);

  const commit = useCallback((next: Project) => {
    setState((s) => ({ ...s, project: next, past: [...s.past.slice(-MAX_HISTORY), s.project], future: [] }));
  }, []);

  const replace = useCallback((next: Project) => {
    setState((s) => ({ ...s, project: next, selected: Math.min(s.selected, next.screens.length - 1) }));
  }, []);

  const patch = useCallback((fn: (p: Project) => Project) => {
    setState((s) => ({ ...s, project: fn(s.project), past: [...s.past.slice(-MAX_HISTORY), s.project], future: [] }));
  }, []);

  const undo = useCallback(() => {
    setState((s) => {
      const prev = s.past[s.past.length - 1];
      if (!prev) return s;
      return { ...s, project: prev, past: s.past.slice(0, -1), future: [s.project, ...s.future].slice(0, MAX_HISTORY) };
    });
  }, []);

  const redo = useCallback(() => {
    setState((s) => {
      const next = s.future[0];
      if (!next) return s;
      return { ...s, project: next, past: [...s.past, s.project], future: s.future.slice(1) };
    });
  }, []);

  const select = useCallback((index: number) => setState((s) => ({ ...s, selected: index })), []);
  const setTarget = useCallback((targetId: string) => setState((s) => ({ ...s, targetId })), []);
  const setLocale = useCallback((locale: string) => setState((s) => ({ ...s, locale })), []);

  const updateScreen = useCallback(
    (index: number, fn: (screen: Screen) => Screen) => {
      patch((p) => ({ ...p, screens: p.screens.map((s, i) => (i === index ? fn(s) : s)) }));
    },
    [patch],
  );

  const actions = useMemo(
    () => ({
      commit,
      replace,
      patch,
      undo,
      redo,
      select,
      setTarget,
      setLocale,
      updateScreen,
      setCopy: (index: number, locale: string, copy: Partial<Copy>) =>
        updateScreen(index, (s) => setCopy(s, locale, copy)),
      setScreenTheme: (index: number, themeId: string | undefined) =>
        updateScreen(index, (s) => ({ ...s, themeId })),
      setScreenLayout: (index: number, layout: LayoutId | undefined) =>
        updateScreen(index, (s) => ({ ...s, layout })),
      setStyle: (style: StyleId | undefined, index?: number) =>
        index == null
          ? patch((p) => ({ ...p, style }))
          : updateScreen(index, (s) => ({ ...s, style })),
      clearLayers: (index: number) => updateScreen(index, (s) => ({ ...s, layers: undefined })),
      setMedia: (index: number, src: string | undefined) =>
        updateScreen(index, (s) => ({ ...s, media: src ? { ...s.media, src } : undefined })),
      addScreen: () => {
        patch((p) => addScreen(p));
        setState((s) => ({ ...s, selected: s.project.screens.length - 1 }));
      },
      duplicateScreen: (index: number) => patch((p) => duplicateScreen(p, index)),
      removeScreen: (index: number) => {
        patch((p) => (p.screens.length > 1 ? removeScreen(p, index) : p));
        setState((s) => ({ ...s, selected: Math.max(0, Math.min(s.selected, s.project.screens.length - 2)) }));
      },
      moveScreen: (from: number, to: number) => {
        patch((p) => moveScreen(p, from, to));
        setState((s) => ({ ...s, selected: to }));
      },
      setProjectName: (name: string) => patch((p) => ({ ...p, name })),
      setAppName: (name: string) => patch((p) => ({ ...p, app: { ...p.app, name } })),
      setAppTagline: (tagline: string) => patch((p) => ({ ...p, app: { ...p.app, tagline } })),
      setTheme: (themeId: string) => patch((p) => ({ ...p, themeId, screens: p.screens.map((s) => ({ ...s, themeId: undefined })) })),
      setDevice: (device: Project['device']) => patch((p) => ({ ...p, device })),
      setGrain: (grain: number) => patch((p) => ({ ...p, settings: { ...p.settings, grain } })),
      setNumbering: (numbering: boolean) => patch((p) => ({ ...p, settings: { ...p.settings, numbering } })),
      setFrame: (showFrame: boolean) => patch((p) => ({ ...p, settings: { ...p.settings, showFrame } })),
      addLocale: (code: string, label: string) =>
        patch((p) => (p.locales.some((l) => l.code === code) ? p : { ...p, locales: [...p.locales, { code, label }] })),
      setDefaultLocale: (code: string) => patch((p) => ({ ...p, defaultLocale: code })),
      // The default demo is the ONCF set: eight real screens with captions and
      // claims, so the first thing anyone sees on the Deck screen is a deck
      // rather than a refusal.
      loadDemoSet: async () => {
        const base = import.meta.env.BASE_URL;
        const res = await fetch(`${base}demo/oncf-set.json`);
        const demo = (await res.json()) as Project;
        demo.screens = demo.screens.map((s) => ({
          ...s,
          media: s.media?.src ? { ...s.media, src: `${base}${s.media.src.replace(/^\//, '')}` } : s.media,
        }));
        replace(demo);
        setState((st) => ({ ...st, locale: demo.defaultLocale }));
      },
      loadDemo: async () => {
        const demo = demoProject();
        const kinds = ['finance', 'habits', 'music', 'recipes'] as const;
        const images = await Promise.all(kinds.map((k) => mockScreenDataUrl(k)));
        demo.screens = demo.screens.map((s, i) => ({ ...s, media: { src: images[i], fit: 'cover' as const, zoom: 1 } }));
        replace(demo);
        setState((s) => ({ ...s, locale: demo.defaultLocale }));
      },
    }),
    [commit, patch, replace, select, setLocale, setTarget, undo, redo, updateScreen],
  );

  // Autosave, debounced.
  useEffect(() => {
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state.project));
      } catch {
        /* quota: keep working, the user can still export */
      }
    }, 600);
  }, [state.project]);

  const target: StoreTarget = TARGETS_BY_ID[state.targetId] ?? TARGETS_BY_ID['appstore-iphone-6.9'];
  return { ...state, target, actions };
}

export type Editor = ReturnType<typeof useEditor>;
