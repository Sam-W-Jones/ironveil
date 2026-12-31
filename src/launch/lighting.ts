import { DirectionalLight, Group, PointLight, type Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import type { Act } from './acting';
import { LAMP_AT } from './breech';
import { lateGo, mix, shock, smooth, span } from './curve';
import { BARREL } from './railKits';
import type { Cues, ShotName } from './timeline';

/** What the lights need to know of a moment. */
export interface Lit {
  readonly shot: ShotName;
  readonly ms: number;
  readonly act: Act;
  readonly cues: Cues;
  readonly side: 1 | -1;
  /** How bright each ring of the barrel is. */
  readonly rings: ArrayLike<number>;
  /** How high the middle of the mech is over its feet. */
  readonly middle: number;
  /** Where the sun is, and where the camera. */
  readonly sun: Vector3;
  readonly camera: Vector3;
  readonly tuning: Tuning;
}

/** How many point lights there are, wherever they are needed: the number never changes, which would compile every material again. */
const POINTS = 4;

/** The lights on the mech: lamps and rings in the ship, the sun and its own flames outside. */
export class Lighting {
  readonly root = new Group();
  private readonly points = Array.from({ length: POINTS }, () => new PointLight(0xffffff, 0, 0, 2));
  private readonly sun = new DirectionalLight(0xffffff, 0);

  constructor() {
    this.root.add(...this.points, this.sun, this.sun.target);
  }

  pose(lit: Lit): void {
    this.sun.intensity = 0;
    if (lit.shot === 'ride') this.riding(lit);
    else if (lit.shot === 'out' || lit.shot === 'pose' || lit.shot === 'dive') this.outside(lit);
    else this.breech(lit);
  }

  private set(i: number, colour: string, strength: number, x: number, y: number, z: number): void {
    const light = this.points[i];
    light.color.set(colour);
    light.intensity = strength;
    light.position.set(x, y, z);
  }

  /** The rings go by too fast to flicker: their light is steady, and comes from all round and ahead. */
  private riding({ act, side, tuning: { launchLight: look, launchFlame: flame } }: Lit): void {
    const cold = look.ringOnMech * 0.42;
    this.set(0, look.ringColour, cold, side * 6.4, 11, 7);
    this.set(1, look.ringColour, cold * 0.7, -side * 6.8, 3, 8);
    this.set(2, flame.colour, flame.light * 0.75 * act.thrust, 0, 6.2, -5.4);
    this.set(3, look.ringColour, cold * 0.5, -side * 6, 12, -3);
  }

  private breech({ shot, ms, act, cues, side, rings, middle, tuning }: Lit): void {
    const { launchLight: look, launchFlame: flame } = tuning;
    const lamps = look.lamp * (1 - 0.75 * lateGo(span(ms, cues.shots.rails.from, cues.fire), 0.8));
    LAMP_AT.slice(0, 2).forEach(([x, y, z], i) =>
      this.set(i, look.lampColour, lamps * (i ? 0.7 : 1), x * side * 0.93, y - 0.9, z),
    );
    // As its vents blow clear, they light its back and the deck behind it.
    if (shot === 'vent') {
      const burst = shock(ms, cues.vent, cues.beat * 1.4, 50);
      const burns = flame.light * look.vents * burst;
      if (burst > 0) this.set(1, flame.colour, burns, 0, middle - 2.5, -6);
    }
    // The nearest rings light its front; once it is among them, those on both sides of it do.
    const among = act.z > 3;
    const near = (z: number): number => {
      const i = (z - BARREL.first) / BARREL.step;
      return ((rings[Math.floor(i)] ?? 0) + (rings[Math.ceil(i)] ?? 0)) / 2;
    };
    const front = act.z + 13;
    const strength = among
      ? near(front)
      : (rings[0] + rings[1] * 0.6 + rings[2] * 0.3 + rings[3] * 0.2) / 1.6;
    // Until the rings light, what comes in as the outer doors part draws its outline.
    const day = look.daylight * smooth(span(ms, cues.doors, cues.shots.rails.from));
    const cold = look.ringOnMech * Math.max(strength, day);
    this.set(2, look.ringColour, cold * (among ? 0.4 : 1), side * 2, BARREL.axis + 6.5, front + 2);
    if (among) this.set(3, flame.colour, flame.light * 1.6, 0, 6, act.z - 7);
    else if (rings[0] > 0) this.set(3, look.ringColour, cold * 0.4, -side * 7, 6, front);
    else this.set(3, look.workColour, look.work, side * 5.5, 15, -9.5);
  }

  private outside({ shot, ms, act, cues, side, middle, sun: at, camera, tuning }: Lit): void {
    const { launchLight: look, launchFlame: flame } = tuning;
    const { sun } = this;
    const out = shot === 'out';
    sun.color.set(look.sunColour);
    sun.intensity =
      look.sun * (out ? 0.34 : 0.4 + 0.6 * span(ms, cues.open - 160, cues.open + 220));
    sun.target.position.set(act.x, act.y + middle, act.z);
    sun.position.copy(at).multiplyScalar(100).add(sun.target.position);
    this.set(
      0,
      look.fillColour,
      look.fill * (out ? 0.6 : 1),
      mix(camera.x, act.x, 0.35) + side * 7,
      mix(camera.y, act.y + middle, 0.4) + 7,
      mix(camera.z, act.z, 0.4),
    );
    this.set(
      1,
      look.earthshineColour,
      look.earthshine * 200,
      act.x - side * 6,
      act.y - 11,
      act.z + 4,
    );
    // Flying head first, its fire is behind its feet, not at its back.
    const burns = flame.light * Math.max(act.thrust * (out ? 0.45 : 0.6), act.wings);
    this.set(
      2,
      flame.colour,
      burns,
      act.x,
      act.y + middle + (out ? 3 : 1.4),
      act.z - (out ? 8 : 4.2),
    );
    const flash = shock(ms, cues.muzzle, 460, 16) * look.flash;
    this.set(3, look.ringColour, out ? look.muzzle * flash : 0, 0, BARREL.axis, 60);
  }

  dispose(): void {
    this.sun.dispose();
    for (const light of this.points) light.dispose();
  }
}
