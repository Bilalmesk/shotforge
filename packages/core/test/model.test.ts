import { describe, expect, it } from 'vitest';
import {
  STORE_TARGETS,
  THEMES,
  addScreen,
  createProject,
  demoProject,
  moveScreen,
  normalizeProject,
  planExports,
  resolveCopy,
  resolveTheme,
  setCopy,
  validateProject,
  validateTargets,
} from '@shotforge/core';

describe('store targets', () => {
  it('has no spec violations', () => {
    expect(validateTargets()).toEqual([]);
  });

  it('covers the sizes each store requires', () => {
    const ids = STORE_TARGETS.map((t) => t.id);
    expect(ids).toContain('appstore-iphone-6.9');
    expect(ids).toContain('appstore-ipad-13');
    expect(ids).toContain('play-phone');
    expect(ids).toContain('play-feature-graphic');
  });

  it('keeps Play screenshots inside the 2.3:1 aspect rule and 320-3840 px', () => {
    for (const t of STORE_TARGETS.filter((s) => s.store === 'googleplay' && s.id !== 'play-feature-graphic')) {
      const long = Math.max(t.width, t.height);
      const short = Math.min(t.width, t.height);
      expect(short).toBeGreaterThanOrEqual(320);
      expect(long).toBeLessThanOrEqual(3840);
      expect(long / short).toBeLessThanOrEqual(2.3);
    }
  });

  it('cites a source for every real store target', () => {
    for (const t of STORE_TARGETS.filter((s) => s.store !== 'universal')) {
      expect(t.source).toMatch(/^https?:\/\//);
    }
  });
});

describe('themes', () => {
  it('ships at least a dozen distinct themes', () => {
    expect(THEMES.length).toBeGreaterThanOrEqual(12);
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(THEMES.length);
  });

  it('uses more than one layout', () => {
    expect(new Set(THEMES.map((t) => t.layout)).size).toBeGreaterThanOrEqual(10);
  });

  it('gives every theme a palette, typography and a frame finish', () => {
    for (const theme of THEMES) {
      expect(theme.palette.ink).toMatch(/^#/);
      expect(theme.typography.headline.size).toBeGreaterThan(40);
      expect(['none', 'soft', 'hard', 'glow']).toContain(theme.frame.shadow);
    }
  });
});

describe('project model', () => {
  it('creates a usable project', () => {
    const project = createProject({ appName: 'Ledger' });
    expect(project.screens.length).toBeGreaterThan(0);
    expect(project.app.name).toBe('Ledger');
    expect(validateProject(project).some((i) => i.level === 'error')).toBe(false);
  });

  it('falls back to the default locale and marks it', () => {
    const project = createProject();
    const copy = resolveCopy(project, project.screens[0]!, 'ja');
    expect(copy.fallback).toBe(true);
    expect(copy.locale).toBe(project.defaultLocale);
  });

  it('keeps translations separate', () => {
    const project = createProject();
    const screen = setCopy(project.screens[0]!, 'es', { headline: 'Hola' });
    expect(screen.copy.es?.headline).toBe('Hola');
    expect(screen.copy.en?.headline).not.toBe('Hola');
  });

  it('reorders screens without losing one', () => {
    const project = demoProject();
    const first = project.screens[0]!.id;
    const moved = moveScreen(project, 0, 2);
    expect(moved.screens[2]!.id).toBe(first);
    expect(moved.screens.length).toBe(project.screens.length);
  });

  it('adds a screen with copy', () => {
    const project = addScreen(createProject());
    expect(project.screens.length).toBe(4);
  });

  it('normalises a partial file', () => {
    const project = normalizeProject({ name: 'x', screens: [{ copy: { en: { headline: 'Hi' } } }] });
    expect(project.version).toBe(1);
    expect(project.screens.length).toBe(1);
    expect(project.settings.showFrame).toBe(true);
  });

  it('applies palette overrides over the theme', () => {
    const project = { ...demoProject(), palette: { accent: '#ff0000' } };
    expect(resolveTheme(project, project.screens[0]).palette.accent).toBe('#ff0000');
  });

  it('warns about untranslated screens', () => {
    const project = createProject();
    const issues = validateProject(project);
    expect(issues.some((i) => i.message.includes('not translated'))).toBe(true);
  });
});

describe('export plan', () => {
  it('plans every screen for every target and locale', () => {
    const project = demoProject();
    const jobs = planExports(project, { targets: ['play-phone', 'appstore-iphone-6.9'], locales: ['en', 'es'] });
    expect(jobs.length).toBe(project.screens.length * 2 * 2);
    expect(jobs.every((j) => j.width === j.target.width && j.height === j.target.height)).toBe(true);
  });

  it('produces unique, sortable file names', () => {
    const jobs = planExports(demoProject(), { targets: ['play-phone'], locales: ['en'] });
    const names = jobs.map((j) => `${j.dir}/${j.filename}`);
    expect(new Set(names).size).toBe(names.length);
    expect(jobs[0]!.filename).toMatch(/^01-.+-en-1080x1920\.jpg$/);
  });

  it('honours the format and screen filters', () => {
    const jobs = planExports(demoProject(), { targets: ['play-phone'], locales: ['en'], format: 'png', screenIndexes: [1] });
    expect(jobs.length).toBe(1);
    expect(jobs[0]!.filename.endsWith('.png')).toBe(true);
  });
});
