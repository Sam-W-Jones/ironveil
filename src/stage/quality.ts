/**
 * How much the 3D stage draws. The simulation and the bullets are the same
 * at every level.
 */
export const QUALITY_LEVELS = ['low', 'medium', 'high'] as const;
export type QualityLevel = (typeof QUALITY_LEVELS)[number];

export interface Quality {
  readonly level: QualityLevel;
  /** The most canvas pixels drawn for each pixel of the page. */
  readonly pixelRatio: number;
  /** The side of the shadow map, or 0 for no shadows. */
  readonly shadowMap: number;
  /** Whether hot orange light glows. */
  readonly bloom: boolean;
  /** Whether bullets light the floor under them. */
  readonly shotLight: boolean;
  /** Samples for each pixel, which smooth the edges. */
  readonly samples: number;
  /** The most canvas pixels Phaser draws for each pixel of the game's 960 by 540. */
  readonly overlayScale: number;
}

const LEVELS: Readonly<Record<QualityLevel, Quality>> = {
  low: {
    level: 'low',
    pixelRatio: 0.5,
    shadowMap: 0,
    bloom: false,
    shotLight: false,
    samples: 0,
    overlayScale: 1,
  },
  medium: {
    level: 'medium',
    pixelRatio: 1,
    shadowMap: 1024,
    bloom: true,
    shotLight: true,
    samples: 2,
    overlayScale: 2,
  },
  high: {
    level: 'high',
    pixelRatio: 2,
    shadowMap: 2048,
    bloom: true,
    shotLight: true,
    samples: 4,
    overlayScale: 3,
  },
};

export const qualityOf = (level: QualityLevel): Quality => LEVELS[level];

/** The level one step down, or null from the lowest. */
export function stepDown(level: QualityLevel): QualityLevel | null {
  const i = QUALITY_LEVELS.indexOf(level);
  return i > 0 ? (QUALITY_LEVELS[i - 1] ?? null) : null;
}

/** Reads ?quality=. Null when it is missing or names no level. */
export function qualityFromQuery(value: string | null): QualityLevel | null {
  return QUALITY_LEVELS.find((level) => level === value) ?? null;
}

/**
 * A first guess from the graphics driver's name: low for a browser drawing
 * in software, medium for graphics built into a processor, high otherwise.
 * A wrong guess on the high side is put right by the step down.
 */
export function guessQuality(driver: string): QualityLevel {
  if (/swiftshader|llvmpipe|softpipe|basic render|software/i.test(driver)) return 'low';
  if (/intel|uhd graphics|iris|mali|adreno|powervr|radeon\(tm\) graphics/i.test(driver)) {
    return 'medium';
  }
  return 'high';
}

/** The graphics driver's name, as the browser gives it, or '' if it will not say. */
export function graphicsDriver(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
}

/** How long frames must run late before the level steps down, and what counts as late. */
const PATIENCE_MS = 3000;
const LATE_MS = 1000 / 48;
/** A gap this long is a pause, such as a hidden tab, not a slow frame. */
const PAUSE_MS = 500;

/**
 * Watches the time between frames, and says when the picture is too much for
 * the machine: frames averaging under 48 a second for three seconds.
 */
export class FrameWatch {
  private total = 0;
  private count = 0;
  /** The mean gap over the last full spell it watched, in milliseconds. */
  mean = 0;
  /** Whether the last frame it took ended a spell. */
  ended = false;

  /** Takes one frame's gap. Returns true when it is time to step down, and starts over. */
  late(gapMs: number): boolean {
    this.ended = false;
    if (gapMs > PAUSE_MS) {
      this.restart();
      return false;
    }
    this.total += gapMs;
    this.count += 1;
    if (this.total < PATIENCE_MS) return false;
    this.mean = this.total / this.count;
    this.ended = true;
    this.restart();
    return this.mean > LATE_MS;
  }

  restart(): void {
    this.total = 0;
    this.count = 0;
  }
}

/** A step down must bring the gap between frames under this share of what it was, or it did not help. */
const WORTH = 0.87;

/**
 * Steps the quality down while frames run late. When a step down does not
 * help, something else sets the pace, such as a battery saver holding the
 * page to 30 frames a second: it goes back up and leaves the quality alone.
 */
export class QualityGuard {
  private readonly watch = new FrameWatch();
  /** The level the last step came down from, and how frames ran there. */
  private tried: { readonly level: QualityLevel; readonly mean: number } | null = null;
  private settled = false;

  /** Takes one frame's gap. Returns the level to change to, or null to stay. */
  next(level: QualityLevel, gapMs: number): QualityLevel | null {
    if (this.settled) return null;
    const late = this.watch.late(gapMs);
    if (!this.watch.ended) return null;
    const { mean } = this.watch;
    const { tried } = this;
    this.tried = null;
    if (tried && mean > tried.mean * WORTH) {
      this.settled = true;
      return tried.level;
    }
    const lower = late ? stepDown(level) : null;
    if (lower) this.tried = { level, mean };
    return lower;
  }

  /** Forgets the frames so far: after a pause, or work that says nothing of how fast frames are drawn. */
  restart(): void {
    this.watch.restart();
  }
}
