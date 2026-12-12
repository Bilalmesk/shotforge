/**
 * Shotforge core types.
 *
 * Everything here is plain data so a project can live in a JSON file, a
 * localStorage slot, or an MCP tool call argument list without translation.
 */

/** The drawing surface Shotforge uses. Both the browser canvas 2D context and
 * the Node (skia) context satisfy this shape, which is what lets the same
 * renderer produce identical pixels in the editor and in the MCP server. */
export interface Ctx {
  canvas: { width: number; height: number };
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  rotate(angle: number): void;
  scale(x: number, y: number): void;
  beginPath(): void;
  closePath(): void;
  moveTo(x: number, y: number): void;
  lineTo(x: number, y: number): void;
  quadraticCurveTo(cx: number, cy: number, x: number, y: number): void;
  bezierCurveTo(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number): void;
  arc(x: number, y: number, r: number, a0: number, a1: number, ccw?: boolean): void;
  ellipse(x: number, y: number, rx: number, ry: number, rot: number, a0: number, a1: number, ccw?: boolean): void;
  rect(x: number, y: number, w: number, h: number): void;
  fill(): void;
  stroke(): void;
  clip(): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  strokeRect(x: number, y: number, w: number, h: number): void;
  clearRect(x: number, y: number, w: number, h: number): void;
  fillText(text: string, x: number, y: number): void;
  strokeText(text: string, x: number, y: number): void;
  measureText(text: string): { width: number };
  createLinearGradient(x0: number, y0: number, x1: number, y1: number): any;
  createRadialGradient(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): any;
  createPattern(source: any, repetition: string): any;
  drawImage(image: any, ...args: number[]): void;
  globalAlpha: number;
  globalCompositeOperation: string;
  fillStyle: any;
  strokeStyle: any;
  lineWidth: number;
  lineJoin: string;
  lineCap: string;
  font: string;
  textAlign: string;
  textBaseline: string;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetX: number;
  shadowOffsetY: number;
  miterLimit: number;
}

/** Anything the host can draw with `drawImage`: an HTMLImageElement in the
 * browser, an Image from @napi-rs/canvas in Node. */
export type ImageSource = any;

export type DeviceKey =
  | 'iphone-6.9'
  | 'iphone-6.5'
  | 'iphone-5.5'
  | 'ipad-13'
  | 'android-phone'
  | 'android-tablet'
  | 'feature-graphic';

export type LayoutId =
  | 'hero-top'
  | 'hero-bottom'
  | 'split-diagonal'
  | 'poster-type'
  | 'cards-stack'
  | 'orbital'
  | 'magazine'
  | 'grid-tiles'
  | 'duotone-strip'
  | 'tilt-stack'
  | 'spotlight'
  | 'ribbon'
  | 'big-number'
  | 'double-device'
  | 'arch'
  | 'timeline'
  | 'quote'
  | 'duo-panel'
  | 'stack-peek'
  | 'frame-inset'
  | 'plinth'
  | 'halo'
  | 'band-stack'
  | 'stage'
  | 'stage-left'
  | 'stage-right'
  | 'stage-low'
  | 'stage-tilt'
  | 'stage-wide'
  | 'stage-arc'
  | 'stage-edge';

export type FontFamily =
  | 'Inter'
  | 'Space Grotesk'
  | 'Instrument Serif'
  | 'Archivo Black'
  | 'JetBrains Mono'
  | 'Manrope'
  | 'Archivo Narrow'
  | 'Oswald'
  | 'Caveat'
  | 'Noto Naskh Arabic'
  | 'Noto Kufi Arabic'
  | 'Cairo'
  | 'Tajawal';

/** The project's writing style. Each one has a Latin family and an Arabic
 * family, so switching language does not drop the design. */
/** How much of a claim on a screenshot the author is willing to defend. Used
 * by the set architect to decide which screen can carry the hook. */
export type ClaimStrength = 'strong' | 'supported' | 'weak' | 'none';

export type StyleId = 'grotesque' | 'display' | 'serif' | 'condensed' | 'mono' | 'script';

export interface FontRef {
  family: FontFamily;
  weight: 400 | 500 | 600 | 700 | 800;
  italic?: boolean;
}

export interface TypeStyle {
  font: FontRef;
  /** Font size in px at the 1320px-wide reference canvas. Scaled per target. */
  size: number;
  lineHeight: number;
  /** Letter spacing in em. Negative tightens display type. */
  tracking: number;
  uppercase?: boolean;
}

export interface Palette {
  bg: string;
  bgAlt: string;
  ink: string;
  inkMuted: string;
  accent: string;
  accentAlt: string;
  surface: string;
  surfaceInk: string;
}

export type BackgroundKind =
  | 'solid'
  | 'gradient'
  | 'mesh'
  | 'rays'
  | 'grid'
  | 'dots'
  | 'waves'
  | 'paper';

export interface BackgroundSpec {
  kind: BackgroundKind;
  /** Colours from the theme palette, or literal hex when a theme wants its own. */
  colors: string[];
  /** Degrees, 90 = left to right. */
  angle?: number;
  /** 0..1, how strongly the decoration layer reads. */
  intensity?: number;
  /** Grid/dot pitch in reference px. */
  pitch?: number;
}

export type DecorKind =
  | 'rings'
  | 'arcs'
  | 'blobs'
  | 'confetti'
  | 'ticker'
  | 'stripes'
  | 'brackets'
  | 'blocks'
  | 'star'
  | 'grain'
  | 'vignette'
  | 'reflection';

export interface DecorSpec {
  kind: DecorKind;
  color?: string;
  /** Placement hint, 0..1 in each axis. */
  x?: number;
  y?: number;
  scale?: number;
  opacity?: number;
}

export interface FrameStyle {
  /** Body colour of the device shell. */
  body: string;
  /** Rim highlight colour. */
  rim: string;
  radius?: number;
  shadow: 'none' | 'soft' | 'hard' | 'glow';
  /** Rotation in degrees. */
  tilt?: number;
  /** Draw a bright inner screen border, as if lit. */
  litEdge?: boolean;
}

export interface Typography {
  headline: TypeStyle;
  subhead: TypeStyle;
  badge: TypeStyle;
  /** Multiplier applied to every size, for themes that want a calmer voice. */
  scale?: number;
}

export interface Theme {
  id: string;
  name: string;
  /** One line describing the look, shown in the picker. */
  mood: string;
  tags: string[];
  layout: LayoutId;
  palette: Palette;
  background: BackgroundSpec;
  typography: Typography;
  frame: FrameStyle;
  decor: DecorSpec[];
  /** Layout-specific knobs: copy alignment, image treatment, and so on. */
  options?: Record<string, string | number | boolean>;
}

export interface Locale {
  code: string;
  label: string;
  rtl?: boolean;
}

export interface Copy {
  headline: string;
  subhead?: string;
  badge?: string;
  /** A single statistic the layout may feature. Only drawn when you set it, so
   * a screenshot never claims a number you did not write. */
  stat?: string;
  /** What that statistic counts, shown under it. */
  statLabel?: string;
  /** Up to three stop labels for route-style layouts (timeline). */
  stops?: string[];
}

export interface ScreenMedia {
  /** Data URL or host-specific source id. The project stores data URLs so a
   * project file is self-contained. */
  src?: string;
  fit?: 'cover' | 'contain';
  zoom?: number;
  offsetY?: number;
  /** Tint applied over the screenshot inside the device, 0..1. */
  tint?: number;
}

/** Everything a composed layer can be. */
export type LayerKind = 'text' | 'rect' | 'ellipse' | 'line' | 'image' | 'device' | 'chip';

export interface LayerFont {
  /** One of the bundled families; list_fonts reports them. */
  family: FontFamily;
  weight?: number;
  /** px at the 1320px reference width; scaled per target. */
  size?: number;
  tracking?: number;
  lineHeight?: number;
  uppercase?: boolean;
  italic?: boolean;
}

/**
 * One element of a composed scene.
 *
 * Geometry is in fractions of the canvas (0..1), so a spec renders the same at
 * every store size. x,y is the top-left corner of the layer's box unless
 * `anchor` says to centre it on that point.
 */
export interface Layer {
  id?: string;
  kind: LayerKind;
  x: number;
  y: number;
  w?: number;
  h?: number;
  /** Degrees, clockwise, about the layer's centre. */
  rotation?: number;
  /** 0..1 */
  opacity?: number;
  /** Paint order; lower paints first. Array order breaks ties. */
  z?: number;
  anchor?: 'top-left' | 'center';
  /** text, chip */
  text?: string;
  font?: LayerFont;
  /** text, chip, rect, ellipse, line: any CSS colour or theme token. */
  fill?: string;
  /** Corner radius as a fraction of the shorter side. */
  radius?: number;
  stroke?: { color: string; width: number };
  /** image source: data URL or host id. */
  src?: string;
  fit?: 'cover' | 'contain';
  /** device layer */
  device?: DeviceKey;
  tilt?: number;
  media?: ScreenMedia;
  frame?: Partial<FrameStyle>;
  /** text: extra space between lines, as a multiplier of the font size. */
  shadow?: number;
  blur?: number;
}

/** Per-screen device overrides, on top of the theme's frame. */
export interface ScreenDevice {
  key?: DeviceKey;
  /** 0.4..1, relative to the layout's own device size. */
  scale?: number;
  tilt?: number;
  /** Nudge as a fraction of the canvas. */
  x?: number;
  y?: number;
  /** 0 = whole device, 1 = cropped at the bottom edge of its box. */
  crop?: number;
  frame?: 'theme' | 'none' | 'flat';
  showFrame?: boolean;
}

export interface ScreenBackground extends BackgroundSpec {
  /** Background image as a data URL, drawn under the colours. */
  image?: string;
  /** How that image fills the canvas. */
  fit?: 'cover' | 'contain';
}

export interface Screen {
  id: string;
  /** Copy keyed by locale code. Missing locales fall back to the default. */
  copy: Record<string, Copy>;
  media?: ScreenMedia;
  themeId?: string;
  layout?: LayoutId;
  /** Per-screen palette overrides, merged over the theme. */
  palette?: Partial<Palette>;
  /** Composed layers. When present the layout is skipped and these paint. */
  layers?: Layer[];
  /** Per-screen background, merged over the theme's. */
  background?: ScreenBackground;
  /** Per-screen device overrides. */
  device?: ScreenDevice;
  /** The claim this screen makes, in the author's words, and how strongly they
   * would defend it. The set architect orders a deck from these. */
  claim?: { text: string; strength: ClaimStrength };
  /** Writing style for this screen only. */
  style?: StyleId;
  hidden?: boolean;
}

export interface Project {
  version: 1;
  name: string;
  app: {
    name: string;
    tagline?: string;
    /** Data URL of the app icon, drawn in the feature graphic. */
    icon?: string;
  };
  themeId: string;
  /** Writing style for the whole project; a screen can override it. */
  style?: StyleId;
  device: DeviceKey;
  locales: Locale[];
  defaultLocale: string;
  screens: Screen[];
  /** Palette overrides applied to every screen. */
  palette?: Partial<Palette>;
  settings: {
    showFrame: boolean;
    /** Overlay film grain on every export. */
    grain: number;
    /** Index shown in the corner of each screenshot (0 = off). */
    numbering: boolean;
  };
}

export interface StoreTarget {
  id: string;
  store: 'appstore' | 'googleplay' | 'universal';
  label: string;
  width: number;
  height: number;
  device: DeviceKey;
  orientation: 'portrait' | 'landscape';
  /** Required by the store for a normal app listing. */
  required?: boolean;
  notes?: string;
  source: string;
}

export interface DeviceSpec {
  key: DeviceKey;
  name: string;
  /** Screen width / height of the physical device. */
  aspect: number;
  /** Corner radius of the shell, as a fraction of shell width. */
  radius: number;
  /** Bezel thickness, as a fraction of shell width. */
  bezel: number;
  screenRadius: number;
  island: 'dynamic' | 'punch' | 'none';
  buttons: boolean;
  source: string;
}

export interface ResolvedCopy extends Copy {
  /** Locale actually used after fallback. */
  locale: string;
  /** True when the copy is a fallback rather than a translation. */
  fallback: boolean;
}

export interface Scene {
  ctx: Ctx;
  W: number;
  H: number;
  /** Scale unit: 1 at a 1320px-wide canvas. */
  u: number;
  theme: Theme;
  copy: ResolvedCopy;
  image?: ImageSource;
  /** Images a composed scene references by source id. */
  images?: Record<string, ImageSource>;
  device: DeviceSpec;
  screen: Screen;
  index: number;
  total: number;
  project: Project;
  rtl: boolean;
  landscape: boolean;
}
