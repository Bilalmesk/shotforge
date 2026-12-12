import { paintBackground, paintGrain } from './background.js';
import { paintDecor } from './decor.js';
import { paintFeatureGraphic, paintLandscape, paintLayout } from './layouts.js';
import { resolveCopy, resolveTheme } from './project.js';
import { DEVICES } from './specs.js';
import type { Ctx, ImageSource, Project, Scene, Screen, StoreTarget } from './types.js';

export interface RenderInput {
  project: Project;
  screen: Screen;
  target: StoreTarget;
  locale: string;
  image?: ImageSource;
  index?: number;
  total?: number;
}

/** Assemble the scene description every painter works from. */
export function buildScene(ctx: Ctx, input: RenderInput): Scene {
  const { project, screen, target } = input;
  const theme = resolveTheme(project, screen);
  const copy = resolveCopy(project, screen, input.locale);
  const device = DEVICES[target.device] ?? DEVICES['iphone-6.9'];
  const landscape = target.width > target.height;
  const u = landscape ? target.height / 1200 : target.width / 1320;
  const locale = project.locales.find((l) => l.code === input.locale);
  return {
    ctx,
    W: target.width,
    H: target.height,
    u,
    theme,
    copy,
    image: input.image,
    device,
    screen,
    index: input.index ?? 0,
    total: input.total ?? project.screens.length,
    project,
    rtl: Boolean(locale?.rtl),
    landscape,
  };
}

/**
 * Paint one screenshot at the exact store pixel size. The canvas IS the export:
 * nothing is drawn at preview scale and upscaled afterwards.
 */
export function paintScreen(ctx: Ctx, input: RenderInput): void {
  const scene = buildScene(ctx, input);
  const layout = input.screen.layout ?? scene.theme.layout;
  paintBackground(ctx, scene.W, scene.H, scene.theme.background, scene.theme.palette);
  paintDecor(ctx, scene);
  if (input.target.id === 'play-feature-graphic') {
    paintFeatureGraphic(scene);
  } else if (scene.landscape) {
    paintLandscape(scene);
  } else {
    paintLayout(scene, layout);
  }
  paintGrain(ctx, scene.W, scene.H, input.project.settings.grain);
}
