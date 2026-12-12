import { paintBackground, paintGrain } from './background.js';
import { paintDecor } from './decor.js';
import { isComposed, paintLayers } from './layers.js';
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
  /** Images referenced by composed layers or a background image, by src. */
  images?: Record<string, ImageSource>;
  index?: number;
  total?: number;
}

/** Assemble the scene description every painter works from. */
export function buildScene(ctx: Ctx, input: RenderInput): Scene {
  const { project, screen, target } = input;
  const resolvedTheme = resolveTheme(project, screen);
  const copy = resolveCopy(project, screen, input.locale);
  const device = DEVICES[target.device] ?? DEVICES['iphone-6.9'];
  const landscape = target.width > target.height;
  const u = landscape ? target.height / 1200 : target.width / 1320;
  const locale = project.locales.find((l) => l.code === input.locale);
  // Copy type is authored in px at the 1320px reference width, so it has to
  // follow the canvas the way every other measurement does. Without this a
  // 157px shelf render draws full-size type into a small canvas and the
  // composition falls apart; with it the shelf render matches a downscaled
  // full-size render.
  const theme = {
    ...resolvedTheme,
    typography: { ...resolvedTheme.typography, scale: (resolvedTheme.typography.scale ?? 1) * u },
  };
  return {
    ctx,
    W: target.width,
    H: target.height,
    u,
    theme,
    copy,
    image: input.image,
    images: input.images,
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
  const background = { ...scene.theme.background, ...(input.screen.background ?? {}) };
  paintBackground(ctx, scene.W, scene.H, background, scene.theme.palette);
  const bgImage = input.screen.background?.image ? scene.images?.[input.screen.background.image] : undefined;
  if (bgImage) {
    const scale =
      input.screen.background?.fit === 'contain'
        ? Math.min(scene.W / bgImage.width, scene.H / bgImage.height)
        : Math.max(scene.W / bgImage.width, scene.H / bgImage.height);
    ctx.save();
    ctx.drawImage(
      bgImage,
      (scene.W - bgImage.width * scale) / 2,
      (scene.H - bgImage.height * scale) / 2,
      bgImage.width * scale,
      bgImage.height * scale,
    );
    ctx.restore();
  }
  paintDecor(ctx, scene);
  if (isComposed(input.screen)) {
    // A composed screen owns its composition: the preset layout is skipped.
    paintLayers(scene);
    paintGrain(ctx, scene.W, scene.H, input.project.settings.grain);
    return;
  }
  if (input.target.id === 'play-feature-graphic') {
    paintFeatureGraphic(scene);
  } else if (scene.landscape) {
    paintLandscape(scene);
  } else {
    paintLayout(scene, layout);
  }
  paintGrain(ctx, scene.W, scene.H, input.project.settings.grain);
}
