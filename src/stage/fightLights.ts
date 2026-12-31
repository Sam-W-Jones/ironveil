import { DirectionalLight, Group, Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import type { SectorLight } from '../data/schemas';
import { place, type Space, type StageView } from './space';

/** The way over the floor the key comes from: x is right, z toward the viewer. How high it stands is the sector's. */
export const KEY_SIDE = new Vector3(-0.5, 0, 0.62).normalize();
/** The way the other two come from. */
const COOL_FROM = new Vector3(-0.8, 0.55, -0.75).normalize();
const WARM_FROM = new Vector3(0.8, 0.6, -0.7).normalize();

/** How far off the lights stand, and how far the key's shadows reach past the edge of the view. */
const DISTANCE = 900;
const MARGIN = 90;

/**
 * The studio's three lights, set for a whole room rather than one mech: the
 * key from above the front, and a cool and a warm one behind that edge
 * everything. The key's shadow map follows the view, so all of its pixels
 * go where you are looking.
 */
export class FightLights {
  readonly root = new Group();
  private readonly keyFrom = new Vector3(0, 1, 0);
  private readonly key = new DirectionalLight(0xfff6ee);
  private readonly cool = new DirectionalLight(0xdfe8ff);
  private readonly warm = new DirectionalLight(0xffeadc);
  /** How strong each is when nothing dims it. */
  private readonly full = new Map<DirectionalLight, number>();

  constructor() {
    this.cool.position.copy(COOL_FROM);
    this.warm.position.copy(WARM_FROM);
    this.root.add(this.key, this.key.target, this.cool, this.warm);
  }

  /** Takes the strengths from the tuning and the sector, and a shadow map `shadowMap` pixels a side, or 0 for none. */
  set(look: Tuning['stage'], light: SectorLight, shadowMap: number): void {
    this.key.intensity = look.keyLight * light.key;
    this.key.color.set(light.keyColor);
    const height = (light.heightDeg * Math.PI) / 180;
    this.keyFrom.copy(KEY_SIDE).multiplyScalar(Math.cos(height)).setY(Math.sin(height));
    this.cool.intensity = look.rimLight * 1.1 * light.rim;
    this.warm.intensity = look.rimLight * 0.9 * light.rim;
    for (const each of [this.key, this.cool, this.warm]) this.full.set(each, each.intensity);
    this.key.castShadow = shadowMap > 0;
    const { shadow } = this.key;
    if (shadowMap > 0 && shadow.mapSize.x !== shadowMap) {
      shadow.mapSize.set(shadowMap, shadowMap);
      // The old map is the old size: without it, a new one is made.
      shadow.map?.dispose();
      shadow.map = null;
    }
    shadow.radius = 3;
    shadow.bias = -0.0008;
    shadow.normalBias = 0.6;
  }

  /** Takes `dark` of their light away, from 0 to 1, until the next call. */
  dim(dark: number): void {
    for (const light of [this.key, this.cool, this.warm]) {
      const full = this.full.get(light) ?? light.intensity;
      light.intensity = full * (1 - dark);
    }
  }

  /** Centres the shadows on what the camera shows. */
  follow(space: Space, view: StageView): void {
    const { target, position, shadow } = this.key;
    place(target.position, space, view.x, view.y, 0);
    position.copy(target.position).addScaledVector(this.keyFrom, DISTANCE);
    const { camera } = shadow;
    // The view's half height is longer on the floor than on the screen.
    const reach = Math.max(view.width, view.height / Math.cos(space.tilt)) / 2 / view.zoom + MARGIN;
    if (camera.right !== reach) {
      Object.assign(camera, { left: -reach, right: reach, top: reach, bottom: -reach });
      camera.near = DISTANCE - reach * 1.5;
      camera.far = DISTANCE + reach * 1.5;
      camera.updateProjectionMatrix();
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const light of [this.key, this.cool, this.warm]) light.dispose();
  }
}
