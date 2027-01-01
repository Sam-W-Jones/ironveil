import {
  Color,
  NeutralToneMapping,
  PCFShadowMap,
  WebGLRenderer,
  type Camera,
  type Scene,
  type Texture,
} from 'three';
import { createSoftboxEnvironment, creep, StudioComposer, type Smear } from '../models';
import { graphicsDriver, qualityOf, type Quality, type QualityLevel } from './quality';
import { toned } from './tone';

/** The backdrop as it is drawn without the glow. */
const behind = new Color();

/** Where the picture goes on the page, in CSS pixels from its host's corner. */
export interface Frame {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** A scene and the camera it is seen through: the fight's, or the refit bay's. */
export interface Shot {
  readonly scene: Scene;
  readonly camera: Camera;
}

/** How a scene is finished, once it is drawn. */
export interface Finish {
  readonly exposure: number;
  /** How strongly hot light glows. */
  readonly bloom: number;
  /** How much colour, and how much light, the picture's edge loses: from 0 to 1. None if left out. */
  readonly drain?: number;
  readonly dark?: number;
  /** How strongly cold light glows, beside the hot. None if left out. */
  readonly cold?: number;
  /** How far a quick camera drags the picture. Not at all if left out. */
  readonly smear?: Smear;
  /** How much of the last picture stays in this one, from 0 to 1. Left out, no picture is held at all. */
  readonly linger?: number;
}

const NO_SMEAR: Smear = [0, 0, 0, 0];

/**
 * The 3D canvas: one renderer, shared by the fight and the refit bay, at one
 * level of quality. It knows nothing of the game.
 */
export class Picture {
  readonly renderer: WebGLRenderer;
  /** What metal reflects. Every scene needs it. */
  environment: Texture;
  /** Called after the browser took the graphics away and gave them back: whatever was painted once must be painted again. */
  onRestored: (() => void) | null = null;
  /** The graphics driver's name, or '' if the browser hides it. */
  readonly driver: string;
  private quality: Quality;
  private frame: Frame = { left: 0, top: 0, width: 0, height: 0 };
  /** The finishing passes for each scene, made when it is first drawn. Only used with bloom. */
  private readonly composers = new Map<Scene, StudioComposer>();

  /** Throws if the browser has no WebGL 2. */
  constructor(host: HTMLElement, level: QualityLevel) {
    this.quality = qualityOf(level);
    // With the finishing passes, their own target is what gets smoothed.
    this.renderer = new WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    const { renderer } = this;
    renderer.setClearColor(0x000000, 1);
    renderer.toneMapping = NeutralToneMapping;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.info.autoReset = false;
    this.driver = graphicsDriver(renderer.getContext());
    this.environment = createSoftboxEnvironment(renderer);
    renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.environment = createSoftboxEnvironment(renderer);
      this.onRestored?.();
    });
    host.append(renderer.domElement);
    this.setLevel(level);
  }

  get level(): Quality {
    return this.quality;
  }

  /** Changes the quality. Scenes must take a new shadow map size themselves. */
  setLevel(level: QualityLevel): void {
    this.quality = qualityOf(level);
    this.renderer.shadowMap.enabled = this.quality.shadowMap > 0;
    for (const composer of this.composers.values()) composer.dispose();
    this.composers.clear();
    this.fit(this.frame, true);
  }

  /** Lays the canvas over `frame`. Does nothing when it is already there. */
  fit(frame: Frame, force = false): void {
    const old = this.frame;
    const moved = frame.left !== old.left || frame.top !== old.top;
    const resized = frame.width !== old.width || frame.height !== old.height;
    if (!moved && !resized && !force) return;
    this.frame = { ...frame };
    const { style } = this.renderer.domElement;
    style.left = `${frame.left}px`;
    style.top = `${frame.top}px`;
    const { width, height } = this.sizeOf(frame);
    this.renderer.setPixelRatio(this.pixelRatio());
    this.renderer.setSize(width, height);
    for (const composer of this.composers.values()) {
      composer.setSize(width, height, this.pixelRatio());
    }
  }

  /** Draws one scene. `dt` is the time since the last frame, in seconds. */
  draw({ scene, camera }: Shot, finish: Finish, dt: number): void {
    const { renderer } = this;
    creep(dt);
    renderer.info.reset();
    renderer.toneMappingExposure = finish.exposure;
    if (!this.quality.bloom) {
      const { background } = scene;
      if (background instanceof Color)
        scene.background = toned(background, finish.exposure, behind);
      renderer.render(scene, camera);
      scene.background = background;
      return;
    }
    let composer = this.composers.get(scene);
    if (!composer) {
      composer = new StudioComposer(renderer, scene, camera, this.quality.samples);
      const { width, height } = this.sizeOf(this.frame);
      composer.setSize(width, height, this.pixelRatio());
      this.composers.set(scene, composer);
    }
    // A scripted scene sees the fight through a camera of its own.
    composer.through(camera);
    composer.bloom.strength = finish.bloom;
    composer.edge(finish.drain ?? 0, finish.dark ?? 0);
    composer.chill(finish.cold ?? 0);
    composer.smear(finish.smear ?? NO_SMEAR);
    composer.linger(finish.linger ?? null);
    composer.render(dt);
  }

  /** What the last frame took: for the debug panel and the tests. */
  cost(): { calls: number; triangles: number } {
    const { calls, triangles } = this.renderer.info.render;
    return { calls, triangles };
  }

  dispose(): void {
    for (const composer of this.composers.values()) composer.dispose();
    this.environment.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  /** The size to draw at, in CSS pixels: at least one, since a squeezed window can leave none. */
  private sizeOf(frame: Frame): { width: number; height: number } {
    return { width: Math.max(1, frame.width), height: Math.max(1, frame.height) };
  }

  private pixelRatio(): number {
    const { pixelRatio } = this.quality;
    // Below 1, the canvas is drawn smaller than the page shows it.
    return pixelRatio < 1 ? pixelRatio : Math.min(pixelRatio, window.devicePixelRatio || 1);
  }
}
