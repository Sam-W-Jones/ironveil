import { Group, Matrix4, Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import type { PlaceId } from '../data/modelIds';
import type { Crate } from '../sim/crates';
import { STEPS_PER_SECOND } from '../sim/time';
import type { World } from '../sim/world';
import { BLOCK_SCALE } from './blocks';
import { numberOf } from './coverModel';
import { flightsOf, flown, settledBy, type Flight, type Ground } from './crateFlight';
import { DAMAGE_STEPS } from './crateForms';
import { CrateMesh } from './crateMesh';
import { CrateShade } from './crateShade';
import { lookMaker } from './looks';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';
import { place, type Space } from './space';
import type { Jolt } from './staging';

/** How fast a hit crate shakes, in radians a second. */
const SHAKES = 90;
/** How long the shade of a broken one takes to go, in seconds. */
const SHADE_FADE = 0.25;
/** How many puffs of dust a breaking one throws up. */
const PUFFS = 8;

const dustLook: (tuning: Tuning) => MarkLook = lookMaker(
  ({ crateLook }) => crateLook.dustColor,
  ({ crateLook }) => ({ colour: markColour(crateLook.dustColor), alpha: 1, soft: 1 }),
);

/** How battered a crate looks: 0 whole, 1 from a third of its health lost, 2 from two thirds. */
export const damageStep = (damage: number, health: number): number =>
  Math.max(0, Math.min(DAMAGE_STEPS - 1, Math.floor((damage / health) * DAMAGE_STEPS + 1e-9)));

/** The seconds since something that happened `steps` steps ago. */
const secondsSince = (steps: number, alpha: number): number =>
  Math.max(0, steps - 1 + alpha) / STEPS_PER_SECOND;

/** How a broken crate's pieces fly, and when the last lies still, in seconds after it broke. */
interface Fall {
  readonly flights: readonly (Flight | null)[];
  readonly settled: number;
}

/** What the browser tests may ask of one crate. */
export interface CrateReport {
  readonly index: number;
  readonly step: number;
  /** Seconds since it broke, or null while it stands. */
  readonly broken: number | null;
}

const at = new Vector3();
const pose = new Matrix4();
const whole = new Matrix4();
const jumped = new Matrix4();
const tipped = new Vector3();

/**
 * The crates of a room (plan, Phase 9): cover that gives way. One shakes as
 * it is hit, shows its damage, and comes apart into pieces that stay on the
 * floor until you leave. All of it goes by what the simulation has noted, so
 * a room made again in the middle of a fight looks as it did.
 */
export class CrateActors {
  readonly root = new Group();
  private readonly holder = new Group();
  private crates: readonly Crate[] = [];
  private falls: (Fall | null)[] = [];
  private made = '';
  /** How much damage breaks one, as it was last drawn. */
  private health = 1;
  private mesh: CrateMesh | null = null;
  private shade: CrateShade | null = null;

  constructor() {
    this.holder.scale.setScalar(BLOCK_SCALE);
    this.root.add(this.holder);
  }

  /** Makes the room's crates, unless they are the ones it has. */
  build({ tuning, crates }: World, room: PlaceId, space: Space, shadow: boolean): void {
    const { crateLook, cover } = tuning;
    const rects = crates.map(({ rect }) => rect);
    const made = JSON.stringify([rects, crateLook, cover, room, space, shadow]);
    if (crates === this.crates && made === this.made) return;
    this.clear();
    this.crates = crates;
    this.made = made;
    if (crates.length === 0) return;
    this.falls = crates.map(() => null);
    this.mesh = new CrateMesh(rects, tuning, room, space, shadow);
    this.holder.add(this.mesh.mesh);
    this.shade = new CrateShade(rects, space, crateLook.shadePx, crateLook.shade);
    this.root.add(this.shade.mesh);
  }

  draw(moment: Moment): void {
    const { mesh, shade } = this;
    if (!mesh || !shade) return;
    this.health = moment.tuning.crates.health;
    this.crates.forEach((crate, i) => {
      if (moment.staging?.leavesOut(crate.rect)) {
        mesh.write(i, 'left out', 1, () => null);
        shade.set(i, 0);
        return;
      }
      if (crate.sinceBroken === null) {
        this.stand(mesh, crate, i, moment);
        shade.set(i, 1);
        return;
      }
      const since = secondsSince(crate.sinceBroken, moment.alpha);
      this.fall(mesh, crate, i, since, moment);
      shade.set(i, Math.max(0, 1 - since / SHADE_FADE));
      dust(crate, since, moment);
    });
  }

  /** One that stands, as its damage has left it, shaking if it was just hit. */
  private stand(mesh: CrateMesh, crate: Crate, i: number, moment: Moment): void {
    const { tuning, alpha, time, staging } = moment;
    const step = damageStep(crate.damage, this.health);
    const sway = swayOf(crate, tuning.crateLook, alpha, time);
    const jolt = staging?.jolt(crate.rect);
    if (jolt) whole.premultiply(joltOf(jolt, i));
    mesh.write(i, `${step} ${sway} ${jolt?.up} ${jolt?.tip}`, 1, (piece) => {
      const dented = piece.poses[step];
      return dented && pose.copy(whole).multiply(dented);
    });
  }

  /** One that is coming apart, or the pieces it left. */
  private fall(mesh: CrateMesh, crate: Crate, i: number, since: number, moment: Moment): void {
    const { litterDark, gravity } = moment.tuning.crateLook;
    const { flights, settled } = (this.falls[i] ??= fallOf(mesh, crate, i, moment));
    const t = Math.min(settled, since);
    mesh.write(i, `broken ${t}`, 1 - (litterDark * t) / settled, (_, piece) => {
      const flight = flights[piece];
      return flight && flown(flight, t, gravity, pose);
    });
  }

  /** What each crate shows now, for the browser tests. */
  report(): CrateReport[] {
    return this.crates.map(({ index, damage, sinceBroken }) => ({
      index,
      step: damageStep(damage, this.health),
      broken: sinceBroken === null ? null : sinceBroken / STEPS_PER_SECOND,
    }));
  }

  private clear(): void {
    this.mesh?.dispose();
    this.shade?.dispose();
    this.mesh = this.shade = null;
    this.crates = [];
    this.falls = [];
  }

  dispose(): void {
    this.clear();
    this.made = '';
    this.root.removeFromParent();
  }
}

/** How a blow of a scripted scene has made one jump: each tips its own way. */
function joltOf({ up, tip }: Jolt, i: number): Matrix4 {
  tipped.set(Math.cos(i * 2.4), 0, Math.sin(i * 2.4));
  return jumped.makeRotationAxis(tipped, tip).setPosition(0, up / BLOCK_SCALE, 0);
}

/** Puts into `whole` how a hit crate shakes: a little to and fro, dying away. Returns how far, to tell one frame's from another's. */
function swayOf(crate: Crate, look: Tuning['crateLook'], alpha: number, time: number): number {
  whole.identity();
  if (crate.sinceHit === null || look.shakeMs <= 0) return 0;
  const left = 1 - (secondsSince(crate.sinceHit, alpha) * 1000) / look.shakeMs;
  if (left <= 0) return 0;
  const far = left * left * Math.sin(time * SHAKES + crate.index);
  const shift = (far * look.shakePx) / BLOCK_SCALE;
  whole.makeRotationZ(-far * 0.03).setPosition(shift, 0, shift * 0.4);
  return far;
}

function fallOf(mesh: CrateMesh, { rect }: Crate, i: number, moment: Moment): Fall {
  const { world, tuning, space } = moment;
  const { arena, crates } = world;
  // Every crate the room had counts, so that the pieces of one lie the same if the room is made again.
  const all = [...arena.cover, ...crates.map((crate) => crate.rect)];
  const ground: Ground = { floor: arena.floor, solid: all.filter((block) => block !== rect) };
  const look = tuning.crateLook;
  const flights = flightsOf(mesh.pieces(i), rect, numberOf(rect), look, space, ground);
  return { flights, settled: settledBy(flights) };
}

/** The dust a breaking crate throws up. It is only grey, so it is no flash. */
function dust({ rect, index }: Crate, since: number, { marks, space, tuning }: Moment): void {
  const { dustMs, dustPx, dustAlpha } = tuning.crateLook;
  const share = (since * 1000) / Math.max(1, dustMs);
  if (share >= 1) return;
  const look = dustLook(tuning);
  for (let i = 0; i < PUFFS; i++) {
    const turn = index + i * 2.4;
    const out = 0.3 + (0.25 * ((i * 3) % PUFFS)) / PUFFS + 0.4 * share;
    const x = rect.x + rect.w * (0.5 + Math.cos(turn) * out);
    const y = rect.y + rect.h * (0.5 + Math.sin(turn) * out);
    place(at, space, x, y, 8 + 14 * share);
    marks.inAir(at, dustPx * (0.5 + 0.8 * share), look, dustAlpha * (1 - share) ** 2);
  }
}
