import type { Point } from '../data/schemas';
import type { Tuning } from '../config/tuning';
import type { BulletStore } from './bulletStore';
import type { Enemy } from './enemy';
import { hurtId } from './pair';
import { createPulse, type Pulse } from './pulse';
import { perSlot, type GearSlot, type PerSlot } from './slots';
import { countOne, type Tally } from './tally';

/**
 * What the heads, back parts and couplings of Phase 12 have to remember. The
 * rules are in files of their own: gearStep.ts says which, and when each runs.
 */

/** The enemy an arm last hit. A pair of them counts as one: see hurtId. */
export interface Mark {
  readonly id: number;
  /** The world's step it was in. */
  readonly tick: number;
  /** Where it was, for the drawing, and how hard the hit was. */
  readonly damage: number;
}

/** What the mech as a whole remembers. It is saved with the player. */
export interface Gear {
  /** Where you point in this step, or null with nothing to point with. */
  aimAt: Point | null;
  /** Whether the trigger is held in this step, and the steps since it last was. */
  held: boolean;
  free: number;
  /** The way you steer in this step, one long at most, or null. */
  steer: Point | null;
  /** The last enemy hit from each slot. */
  readonly hits: Record<GearSlot, Mark | null>;
  /** Steps left in which firing adds no heat. */
  cold: number;
  /** Kills since one last left scrap. */
  graves: number;
  /** The most loose heat held since the arms were last cool, as a share. */
  peak: number;
  /** Where the last few dashes began, and how many steps ago. */
  readonly dashes: { readonly x: number; readonly y: number; age: number }[];
  /** The enemy a strike has turned your other arms on, and for how many more steps. */
  follow: { readonly id: number; left: number } | null;
  /** The enemy your hook has just brought beside you, a place far off that way, and for how many more steps a gun greets it: see greet.ts. */
  greet: { readonly id: number; readonly x: number; readonly y: number; left: number } | null;
  /** The slot whose shield is off on its way, or null. */
  disc: GearSlot | null;
}

export const createGear = (): Gear => ({
  ...{ aimAt: null, held: false, free: 0, steer: null, hits: perSlot(() => null) },
  ...{ cold: 0, graves: 0, peak: 0, dashes: [], follow: null, greet: null, disc: null },
});

/** What one back part remembers, whichever of them it is. */
export interface BackGear {
  /** How many missiles a rack holds. Null until it has been looked at, and then it is full. */
  rounds: number | null;
  /** How many of them are still to go in the salvo Q has begun. */
  salvo: number;
  /** Steps until a rack launches by itself again, or until a bank loses what it holds. */
  wait: number;
  /** Steps until a bank that is full fires, or null. */
  due: number | null;
  /** Missiles launched, so that they go from each side in turn. */
  launched: number;
  /** The damage a bank's next beam would do, and how many steps of fire have gone into it. */
  store: number;
  filling: number;
  /** Steps since the drones were sent off, or null while they are here. */
  away: number | null;
  /** Steps since a drone last ate a shot. */
  sinceAte: number;
  /** Steps since the jets lifted the mech, or null on the floor. */
  lift: number | null;
  /** Steps since the fins began to drag, or null. */
  drag: number | null;
  /** The recharge of what Q does, for those that have none of the older ones. */
  readonly press: Pulse;
}

export const createBackGear = (): BackGear => ({
  ...{ rounds: null, salvo: 0, wait: 0, due: null, launched: 0 },
  ...{ store: 0, filling: 0, away: null, sinceAte: 0, lift: null, drag: null },
  press: createPulse(),
});

/** Ground that stays where it was made and keeps enemy bullets out: a ring, or a dome. See wards.ts. */
export interface Ward extends Point {
  readonly kind: 'ring' | 'dome';
  readonly radius: number;
  age: number;
  readonly steps: number;
}

/** Where on its mech a beam starts: ahead of its middle and to its right, as it aims. */
export interface BeamHold {
  readonly ahead: number;
  readonly aside: number;
  /** The way the mech faced as it fired, in radians. */
  readonly aim: number;
  /** How far off that it points, and goes on doing as the mech turns, as far as `arms.beamTurnDeg`. Null for one that keeps its own way. */
  readonly toe: number | null;
}

/** Where a beam went into something, and how many steps old it was then. */
interface BeamMark extends Point {
  readonly age: number;
}

/** One beam of yours, of a bank or of a gun that fires them: see beams.ts. */
export interface Beam {
  /** Whose it is: 0 for you, and 1 up for each mech of yours across the room. */
  readonly who: number;
  /** How that mech holds it. Null for one that stays where it was fired, as a drone's. */
  readonly hold: BeamHold | null;
  /** Where it starts, and the way it points. */
  x: number;
  y: number;
  angle: number;
  /** The length of the barrel at its start: it strikes what is beside that, and is not seen there. */
  readonly barrel: number;
  /** How far it turns in a step. */
  readonly turn: number;
  readonly halfWidth: number;
  /** What it does to the first thing it strikes, and the share of that it does to all the others. */
  readonly damage: number;
  readonly behind: number;
  /** The arm whose shot it is, or whose shots it is made of. */
  readonly slot: GearSlot;
  /** The farthest it goes, and how far it reaches now. */
  readonly range: number;
  length: number;
  age: number;
  /** How many steps it stands, and how many its trace takes to go after that. */
  readonly steps: number;
  readonly fade: number;
  /** The enemies it has met, each of which it hurts once, and where it went into each. */
  readonly struck: number[];
  readonly marks: BeamMark[];
  /** What it bursts into at the first thing it meets, where it ends: an index among your bullets' bursts. Null for one that goes through. */
  burst: { readonly id: string; readonly hard: number } | null;
  /** Whether it is thin and hard, as one gun's shot, and no bank's. */
  readonly thin: boolean;
}

/** The moments a player should see and hear, each for a part or a coupling. They change nothing. */
export type FlareKind =
  | 'launch'
  | 'loaded'
  | 'beam'
  | 'freeze'
  | 'jam'
  | 'cold'
  | 'heap'
  | 'pickup'
  | 'assay'
  | 'blades'
  | 'drag'
  | 'riposte'
  | 'reprisal'
  | 'bloom'
  | 'whiteHeat'
  | 'relay'
  | 'clear'
  | 'eat'
  | 'sent'
  | 'built'
  | 'both'
  | 'follow'
  | 'throw'
  | 'catch'
  | 'edge'
  | 'hotStart'
  | 'handOver'
  | 'lift'
  | 'settle'
  | 'greet'
  | 'shatter'
  | 'heave'
  | 'breach'
  | 'gather'
  | 'collapse'
  | 'blunderbuss'
  | 'relieve'
  | 'covered';

export interface Flare extends Point {
  readonly kind: FlareKind;
  /** How large it is, in pixels, or the way it goes, in radians, where it has one. */
  readonly size: number;
  readonly angle: number;
  age: number;
}

/** What the parts have put in the room. It goes with the bullets when the room does. */
export interface Field {
  readonly wards: Ward[];
  readonly beams: Beam[];
  readonly flares: Flare[];
}

export const createField = (): Field => ({ wards: [], beams: [], flares: [] });

export function clearField({ wards, beams, flares }: Field): void {
  wards.length = 0;
  beams.length = 0;
  flares.length = 0;
}

/** The most kept at once, and how many steps each is kept for the drawing. */
const MOST_FLARES = 48;
export const FLARE_STEPS = 45;

/** Notes a moment for the drawing and the sound. */
export function flare(
  { field, tally }: { readonly field: Field; readonly tally: Tally },
  kind: FlareKind,
  { x, y }: Point,
  size = 0,
  angle = 0,
): void {
  countOne(tally.moments, kind);
  if (field.flares.length >= MOST_FLARES) field.flares.shift();
  field.flares.push({ kind, x, y, size, angle, age: 0 });
}

export function ageFlares({ flares }: Field): void {
  for (const each of flares) each.age += 1;
  while (flares.length > 0 && flares[0].age > FLARE_STEPS) flares.shift();
}

/** Whether one of your bullets is a wave or a thrown shield, which the stage draws as what it is. */
export function hasOwnLook(store: BulletStore, i: number): boolean {
  const maker = store.origin[i] < 0 ? null : store.makerIds[store.origin[i]];
  return maker === 'wave' || maker === 'disc';
}

/** The living enemy with this id, as marks keep it, or null. */
export const markedOne = (enemies: readonly Enemy[], id: number | undefined): Enemy | null =>
  id === undefined ? null : (enemies.find((enemy) => hurtId(enemy) === id) ?? null);

/** The enemy nearest to a point, or null with none. `passOver` leaves some out. */
export function nearestTo(
  enemies: readonly Enemy[],
  at: Point,
  within = Infinity,
  passOver?: (enemy: Enemy) => boolean,
): Enemy | null {
  let nearest: Enemy | null = null;
  let best = within;
  for (const enemy of enemies) {
    if (passOver?.(enemy)) continue;
    const gap = Math.hypot(enemy.x - at.x, enemy.y - at.y) - enemy.def.radius;
    if (gap >= best) continue;
    nearest = enemy;
    best = gap;
  }
  return nearest;
}

/** The settings of enemies, which many of these rules pass on. */
export type EnemyRules = Tuning['enemies'];
export type { GearSlot, PerSlot };
