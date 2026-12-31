import { PerspectiveCamera, Scene, type Object3D } from 'three';
import type { Tuning } from '../config/tuning';
import {
  createStudioLights,
  STUDIO_ENVIRONMENT_INTENSITY,
  studioBackground,
  StudioFloor,
} from '../models';
import type { Finish, Picture } from '../stage/picture';
import type { Box } from './bayView';

/** The reference's camera: how wide it sees, the height it looks at, and how much of the mech's height and width it fits. */
export const FOV = 24;
export const LOOK_AT = 5.75;
export const FIT_HEIGHT = 12.7;
const FIT_WIDTH = 9;

/** How much of the studio a page this high shows from top to bottom, in model units, when a mech fills `box`. */
export const shownBy = (box: Box, height: number): number =>
  Math.max(
    (FIT_HEIGHT * height) / Math.max(1, box.height),
    (FIT_WIDTH * height) / Math.max(1, box.width),
  );

/**
 * The dark studio the refit bay is in: its lights, its floor and its camera.
 * There is one, and whatever is to be looked at stands in it in turn: your
 * mech in the bay, and one thing at a time in the codex.
 */
export class Studio {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(FOV, 1, 0.5, 160);
  private readonly lights = createStudioLights();
  private readonly floor: StudioFloor;
  private guest: Object3D | null = null;
  /** What the lights were bright at, for `dim`. */
  private readonly bright = [this.lights.key, this.lights.rimCool, this.lights.rimWarm].map(
    (light) => light.intensity,
  );

  constructor(private readonly picture: Picture) {
    const background = studioBackground();
    this.floor = new StudioFloor(background);
    this.scene.background = background;
    this.scene.environment = picture.environment;
    this.scene.environmentIntensity = STUDIO_ENVIRONMENT_INTENSITY;
    this.scene.add(this.lights.group, this.floor.group);
  }

  /** Whether this quality has shadows, for whoever builds a model to stand here. */
  get shadow(): boolean {
    return this.picture.level.shadowMap > 0;
  }

  /** Stands `guest` in the light, in place of whatever stood there. Call before each draw: it costs nothing when nothing changed. */
  stand(guest: Object3D): void {
    this.setShadows();
    if (this.guest === guest) return;
    this.guest?.removeFromParent();
    this.guest = guest;
    this.scene.add(guest);
  }

  /**
   * Turns the studio's lights down to `share` of what they were, and its floor off, for a set that
   * lights itself. `reflect` is how much of the reflections stay. 1 and 1 put it back.
   */
  dim(share: number, reflect: number): void {
    const { key, rimCool, rimWarm } = this.lights;
    [key, rimCool, rimWarm].forEach((light, i) => (light.intensity = this.bright[i] * share));
    this.floor.group.visible = share >= 1;
    this.scene.environmentIntensity = STUDIO_ENVIRONMENT_INTENSITY * reflect;
  }

  /** Gives the main light the shadows this quality asks for. */
  private setShadows(): void {
    const { key } = this.lights;
    const size = this.picture.level.shadowMap;
    key.castShadow = size > 0;
    if (size === 0 || key.shadow.mapSize.x === size) return;
    key.shadow.mapSize.set(size, size);
    key.shadow.map?.dispose();
    key.shadow.map = null;
  }

  /** Takes the studio's reflections again, after the graphics were lost. */
  restore(): void {
    this.scene.environment = this.picture.environment;
  }

  /**
   * Places the camera, tipped down by `tilt` radians, so that something as
   * large as a mech fills `box` on a page of this size, with `lookAt` in the
   * middle of it. Of something `large` times that size it stands that much farther
   * off, so that it still fits.
   */
  aim(box: Box, width: number, height: number, tilt: number, lookAt = LOOK_AT, large = 1): void {
    const { camera } = this;
    const visible = large * shownBy(box, height);
    const distance = visible / 2 / Math.tan((FOV * Math.PI) / 360);
    camera.aspect = width / height;
    camera.setViewOffset(
      width,
      height,
      width / 2 - (box.x + box.width / 2),
      height / 2 - (box.y + box.height / 2),
      width,
      height,
    );
    camera.position.set(0, lookAt + Math.sin(tilt) * distance, Math.cos(tilt) * distance);
    camera.lookAt(0, lookAt, 0);
    camera.updateMatrixWorld();
  }

  /** Draws it. `finish` is for a set that is finished in a way of its own. */
  draw(tuning: Tuning, dt: number, finish: Partial<Finish> = {}): void {
    this.picture.draw(this, { ...tuning.stage, ...finish }, dt);
  }

  dispose(): void {
    this.floor.dispose();
    this.lights.key.dispose();
  }
}
