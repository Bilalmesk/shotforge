import { DEVICES, STORE_TARGETS } from './specs.js';
import { applyStyle } from './typography.js';
import { getTheme } from './themes.js';
import type { Copy, Locale, Project, ResolvedCopy, Screen, Theme } from './types.js';

let counter = 0;
export function newId(prefix = 'scr'): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter.toString(36)}`;
}

export interface CreateProjectOptions {
  name?: string;
  appName?: string;
  themeId?: string;
  device?: Project['device'];
  locales?: Locale[];
  screens?: Partial<Screen>[];
}

const DEFAULT_LOCALES: Locale[] = [
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
  { code: 'de', label: 'Deutsch' },
  { code: 'ja', label: '日本語' },
];

export function createProject(opts: CreateProjectOptions = {}): Project {
  const theme = getTheme(opts.themeId);
  return {
    version: 1,
    name: opts.name ?? 'Untitled screenshots',
    app: { name: opts.appName ?? 'Your app', tagline: '' },
    themeId: theme.id,
    device: opts.device ?? 'iphone-6.9',
    locales: opts.locales ?? DEFAULT_LOCALES,
    defaultLocale: (opts.locales ?? DEFAULT_LOCALES)[0]?.code ?? 'en',
    screens: (opts.screens ?? [{}, {}, {}]).map((s, i) => ({
      id: s.id ?? newId(),
      copy: s.copy ?? {
        en: {
          headline: ['Say it in one line', 'Show the thing that matters', 'Finish in seconds'][i % 3] ?? 'Add a headline',
          subhead: 'One short line of support copy that earns the tap.',
          badge: i === 0 ? 'New' : undefined,
        },
      },
      media: s.media,
      themeId: s.themeId,
      layout: s.layout,
      palette: s.palette,
    })),
    settings: { showFrame: true, grain: 0.35, numbering: false },
  };
}

/** A demo project that shows off the engine; used by the site and the MCP example. */
export function demoProject(): Project {
  const p = createProject({
    name: 'Ledger demo set',
    appName: 'Ledger',
    themeId: 'aurora',
    screens: [
      {
        copy: {
          en: {
            badge: 'Money, clear',
            headline: 'Every account, one quiet view',
            subhead: 'Balances, bills and spending without the spreadsheet.',
            stat: '4',
            statLabel: 'accounts in one view',
            stops: ['Payday', 'Bills', 'Left over'],
          },
          es: {
            badge: 'Dinero claro',
            headline: 'Todas tus cuentas, en una vista',
            subhead: 'Saldos, facturas y gastos sin hojas de cálculo.',
            stat: '4',
            statLabel: 'cuentas en una vista',
            stops: ['Nómina', 'Facturas', 'Sobrante'],
          },
        },
      },
      {
        copy: {
          en: {
            badge: 'Insights',
            headline: 'Know where the month went',
            subhead: 'Automatic categories, weekly summaries, zero tagging.',
            stat: '12',
            statLabel: 'months of history',
            stops: ['Rent', 'Groceries', 'Fun'],
          },
          es: {
            badge: 'Análisis',
            headline: 'Sabe a dónde fue el mes',
            subhead: 'Categorías automáticas y resúmenes semanales.',
            stat: '12',
            statLabel: 'meses de historial',
            stops: ['Alquiler', 'Compra', 'Ocio'],
          },
        },
      },
      {
        copy: {
          en: {
            badge: 'Bills',
            headline: 'Never miss a due date again',
            subhead: 'Quiet reminders a week before anything is charged.',
            stat: '7',
            statLabel: 'days of warning',
            stops: ['Charged', 'Reminder', 'Due'],
          },
        },
      },
      {
        copy: {
          en: {
            badge: 'Shared',
            headline: 'Household budgets that add up',
            subhead: 'Split the rent, keep the rest yours.',
            stat: '2',
            statLabel: 'people, one budget',
            stops: ['Rent', 'Split', 'Settled'],
          },
        },
      },
    ],
  });
  p.app.tagline = 'Personal finance that stays out of the way';
  p.settings.grain = 0.3;
  return p;
}

export function resolveTheme(project: Project, screen?: Screen): Theme {
  const theme = getTheme(screen?.themeId ?? project.themeId);
  const palette = { ...theme.palette, ...(project.palette ?? {}), ...(screen?.palette ?? {}) };
  const style = screen?.style ?? project.style;
  const typography = applyStyle(theme.typography, style);
  return { ...theme, palette, typography };
}

/** Locale fallback: requested locale, then project default, then the first one
 * that has copy. Marks the result so the UI can warn about untranslated screens. */
export function resolveCopy(project: Project, screen: Screen, locale: string): ResolvedCopy {
  const direct = screen.copy[locale];
  if (direct) return { ...direct, locale, fallback: false };
  const fallback = screen.copy[project.defaultLocale] ?? Object.values(screen.copy)[0];
  if (fallback) return { ...fallback, locale: project.defaultLocale, fallback: true };
  return { headline: '', locale: project.defaultLocale, fallback: true };
}

export function setCopy(screen: Screen, locale: string, copy: Partial<Copy>): Screen {
  const existing = screen.copy[locale] ?? { headline: '' };
  // A field that was not passed must not erase what is there: callers build the
  // patch from optional arguments, so an absent headline arrives as undefined and
  // a plain spread would wipe it. Setting a badge used to delete the headline.
  const patch = Object.fromEntries(Object.entries(copy).filter(([, value]) => value !== undefined));
  return { ...screen, copy: { ...screen.copy, [locale]: { ...existing, ...patch } } };
}

export function addScreen(project: Project, screen?: Partial<Screen>): Project {
  const template = screen ?? {
    copy: { [project.defaultLocale]: { headline: 'New screen', subhead: '', badge: '' } },
  };
  return {
    ...project,
    screens: [...project.screens, { id: newId(), copy: template.copy ?? { [project.defaultLocale]: { headline: 'New screen' } }, media: template.media, themeId: template.themeId, layout: template.layout }],
  };
}

export function moveScreen(project: Project, from: number, to: number): Project {
  const screens = [...project.screens];
  if (from < 0 || from >= screens.length) return project;
  const [item] = screens.splice(from, 1);
  if (!item) return project;
  const clamped = Math.max(0, Math.min(screens.length, to));
  screens.splice(clamped, 0, item);
  return { ...project, screens };
}

export function duplicateScreen(project: Project, index: number): Project {
  const src = project.screens[index];
  if (!src) return project;
  const screens = [...project.screens];
  screens.splice(index + 1, 0, { ...structuredCloneSafe(src), id: newId() });
  return { ...project, screens };
}

export function removeScreen(project: Project, index: number): Project {
  return { ...project, screens: project.screens.filter((_, i) => i !== index) };
}

function structuredCloneSafe<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export interface ValidationIssue {
  level: 'error' | 'warn';
  message: string;
  screenId?: string;
}

/** Structural checks an agent or the editor can run before exporting. */
export function validateProject(project: Project): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!project.screens.length) issues.push({ level: 'error', message: 'A project needs at least one screen.' });
  if (project.screens.length > 10) issues.push({ level: 'warn', message: 'Both stores cap a set at 10 screenshots per device size.' });
  if (!project.locales.some((l) => l.code === project.defaultLocale)) {
    issues.push({ level: 'error', message: 'The default locale is not in the locale list.' });
  }
  if (!DEVICES[project.device]) issues.push({ level: 'error', message: `Unknown device "${project.device}".` });
  if (!getTheme(project.themeId).id) issues.push({ level: 'error', message: `Unknown theme "${project.themeId}".` });
  for (const screen of project.screens) {
    const copy = resolveCopy(project, screen, project.defaultLocale);
    if (!copy.headline.trim()) {
      issues.push({ level: 'error', message: 'Screen has no headline in the default locale.', screenId: screen.id });
    }
    if (copy.headline.length > 70) {
      issues.push({ level: 'warn', message: `Headline is ${copy.headline.length} characters; long headlines get shrunk to fit.`, screenId: screen.id });
    }
    for (const locale of project.locales) {
      if (!screen.copy[locale.code]) {
        issues.push({ level: 'warn', message: `Screen is not translated to ${locale.label}; the default copy is used.`, screenId: screen.id });
      }
    }
  }
  return issues;
}

/** Tolerant loader: fills missing fields so older files keep opening. */
export function normalizeProject(input: unknown): Project {
  const raw = (input ?? {}) as Partial<Project>;
  const base = createProject();
  const locales = raw.locales?.length ? raw.locales : base.locales;
  return {
    version: 1,
    name: raw.name ?? base.name,
    app: { name: raw.app?.name ?? base.app.name, tagline: raw.app?.tagline ?? '', icon: raw.app?.icon },
    themeId: getTheme(raw.themeId).id,
    device: raw.device && DEVICES[raw.device] ? raw.device : base.device,
    locales,
    defaultLocale: raw.defaultLocale ?? locales[0]?.code ?? 'en',
    screens: (raw.screens?.length ? raw.screens : base.screens).map((s) => ({
      id: s.id ?? newId(),
      copy: s.copy ?? { en: { headline: 'Add a headline' } },
      media: s.media,
      themeId: s.themeId,
      layout: s.layout,
      palette: s.palette,
    })),
    palette: raw.palette,
    settings: {
      showFrame: raw.settings?.showFrame ?? true,
      grain: raw.settings?.grain ?? 0.3,
      numbering: raw.settings?.numbering ?? false,
    },
  };
}

export const DEFAULT_TARGET = STORE_TARGETS[0];
