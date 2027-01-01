import { DirectionalLight, Group, PointLight, Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import type { Act } from './acting';
import { LAMP_AT } from './breech';
import { lateGo, mix, shock, smooth, span } from './curve';
import { BARREL } from './railKits';
import { isFall, type Cues, type ShotName } from './timeline';

/** What the lights need to know of a moment. */
export interface Lit {
  readonly shot: ShotName;
  readonly ms: number;
  readonly act: Act;
  readonly cues: Cues;
  readonly side: 1 | -1;
  /** How bright each ring of the barrel is. */
  readonly rings: ArrayLike<number>;
  /** How high the middle of the mech is over its feet, and how far out it reaches to a side. */
  readonly middle: number;
  readonly half: number;
  /** Where the sun is, and where the camera. */
  readonly sun: Vector3;
  readonly camera: Vector3;
  readonly tuning: Tuning;
}

/** How many point lights there are, wherever they are needed: the number never changes, which would compile every material again. */
const POINTS = 4;
/** How many beats after the muzzle its flash has faded, and the light along the mech's far side begins. */
const RIM_FROM = 0.65;

/** The lights on the mech: lamps and rings in the ship, the sun and its own flames outside. */
export class Lighting {
  readonly root = new Group();
  private readonly over = new Vector3();
  private readonly points = Array.from({ length: POINTS }, () => new PointLight(0xffffff, 0, 0, 2));
  private readonly sun = new DirectionalLight(0xffffff, 0);

  constructor() {
    this.root.add(...this.points, this.sun, this.sun.target);
  }

  pose(lit: Lit): void {
    this.sun.intensity = 0;
    if (lit.shot === 'ride') this.riding(lit);
    else if (lit.shot === 'out') this.outside(lit);
    else if (isFall(lit.shot)) this.falling(lit);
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
    // An arm held out close to a lamp would glare, and so would many small plates that go by the lens: for that look they stand farther off, and light it less.
    // Nor may their patch on the deck, which the lens goes low across as the clamps close.
    const [off, bright] = shot === 'eyes' ? [1.7, 1.57] : [1, shot === 'clamps' ? 0.8 : 1];
    LAMP_AT.slice(0, 2).forEach(([x, y, z], i) =>
      this.set(
        i,
        look.lampColour,
        lamps * (i ? 0.7 : 1) * bright,
        x * side * 0.93 * off,
        y - 0.9,
        z * off,
      ),
    );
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
    // As its vents blow clear, they light its back and the deck behind it. There is no other light ahead of it yet.
    if (ms > cues.vent && ms < cues.doors) {
      const burst = shock(ms, cues.vent, cues.beat * 1.4, 50);
      this.set(2, flame.colour, flame.light * look.vents * burst, 0, middle - 2.5, -6);
    }
    if (among) this.set(3, flame.colour, flame.light * 1.6, 0, 6, act.z - 7);
    else if (rings[0] > 0) this.set(3, look.ringColour, cold * 0.4, -side * 7, 6, front);
    else this.set(3, look.workColour, look.work, side * 5.5, 15, -9.5);
  }

  /** The sun, what the camera's side has, and what comes up from below: the same all the way from the muzzle to the ground. */
  private around(
    { act, side, middle, sun: at, camera, tuning: { launchLight: look } }: Lit,
    below: string,
  ): void {
    const { sun } = this;
    sun.color.set(look.sunColour);
    sun.intensity = look.sun;
    sun.target.position.set(act.x, act.y + middle, act.z);
    sun.position.copy(at).multiplyScalar(100).add(sun.target.position);
    this.set(
      0,
      look.fillColour,
      look.fill,
      mix(camera.x, act.x, 0.35) + side * 7,
      mix(camera.y, act.y + middle, 0.4) + 7,
      mix(camera.z, act.z, 0.4),
    );
    this.set(1, below, look.earthshine * 200, act.x - side * 6, act.y - 11, act.z + 4);
  }

  /** The sun's edge on its far side: as the camera comes round it in the fall, `over` has the light go over to the other, up to 1. Farther off from a broad mech than from a slight one: a broad one fills more of the picture with its plates. */
  private edge(
    { act, side, middle, half, tuning: { launchLight: look } }: Lit,
    share: number,
    over = 0,
  ): void {
    const off = half * 1.6 + 1.5;
    const [x, y] = [act.x - side * off * (1 - 2 * over), act.y + middle + off];
    this.set(3, look.sunColour, look.rim * share, x, y, act.z);
  }

  private outside(lit: Lit): void {
    const { ms, act, cues, middle, tuning } = lit;
    const { launchLight: look, launchFlame: flame } = tuning;
    this.around(lit, look.earthshineColour);
    // Flying head first, its fire is behind its feet, not at its back.
    const burns = flame.light * act.thrust * 0.45;
    this.set(2, flame.colour, burns, act.x, act.y + middle + 3, act.z - 8);
    // The muzzle's flash; and once that has faded, the same light is the sun's edge on the mech's far side.
    const beats = (ms - cues.muzzle) / cues.beat;
    if (beats >= RIM_FROM) {
      this.edge(lit, smooth(span(beats, RIM_FROM, RIM_FROM + 0.3)));
      return;
    }
    const faded = span(beats, RIM_FROM - 0.3, RIM_FROM);
    const flash = shock(ms, cues.muzzle, 460, 16) * look.flash * (1 - faded);
    this.set(3, look.ringColour, look.muzzle * flash, 0, BARREL.axis, 60);
  }

  /** Down to the ground: at first the light is as it was outside, then the burning air's, and last the lamps' below and its own fire's. */
  private falling(lit: Lit): void {
    const { shot, ms, act, cues, side, middle, tuning } = lit;
    const { launchLight: look, launchFlame: flame, launchFall: fall } = tuning;
    this.around(lit, shot === 'under' ? look.lampColour : look.earthshineColour);
    const { from, to } = cues.shots.over;
    const round = smooth(span(ms, mix(from, to, 0.35), to));
    this.edge(lit, 1, round);
    const [sin, cos] = [Math.sin(act.pitch), Math.cos(act.pitch)];
    const [y, z] = [act.y + middle, act.z];
    // From over it: from near the lens, or across from it, each ring on its back and its knees would glare in turn.
    this.points[0].position.lerp(this.over.set(-side * 5, y + 13, z - 11), round);
    if (ms < cues.burn) {
      // Whatever burns is at its back or its feet.
      const burns = flame.light * act.thrust * 0.45;
      this.set(2, flame.colour, burns, 0, y - cos * 8 + 3, z - sin * 8);
    } else if (shot === 'air') {
      this.set(2, fall.airColour, flame.light * act.heat * 1.5, 0, y - middle * 1.5, z + 3);
    } else {
      this.set(
        2,
        flame.colour,
        flame.light * act.thrust,
        0,
        y - cos * middle * 1.35,
        z - sin * middle - 1.5,
      );
    }
  }

  dispose(): void {
    this.sun.dispose();
    for (const light of this.points) light.dispose();
  }
}
