import type { Tuning } from '../config/tuning';
import type { CrateMemory } from './crates';
import type { Point, SectorDef } from '../data/schemas';
import type { Enemy } from './enemies';
import type { Heap } from './heaps';
import type { MapRoom, RoomId, SectorMap, Side } from './map';
import type { Rng } from './rng';
import type { Salvage } from './salvage';
import { stepsIn } from './time';
import type { Waves } from './waves';
import type { World } from './world';

/**
 * Where a run is (plan, Phase 3), and the questions the stage, the HUD and
 * the summary ask about it. A world is one run: a new run is a new world with
 * a new seed. What changes any of this is in run.ts.
 */

/**
 * What the current room is doing:
 * - `quiet`: it has no fight, as the start and the salvage bay;
 * - `arriving`: its fight is about to start. Its doors are already locked (see doors.ts);
 * - `fighting`: its fight is on;
 * - `cleared`: its fight is won.
 */
export type RoomPhase = 'quiet' | 'arriving' | 'fighting' | 'cleared';

/** A knock this many steps ago is as good as none. */
export const LONG_AGO = 1_000_000;

/** What is remembered of each room until the sector ends. */
export interface RoomState {
  visited: boolean;
  /** Whether its fight has been won. Never true of a room without one. */
  cleared: boolean;
  /** What lay on its floor when you left. The current room's is in world.floor instead. */
  floor: readonly Salvage[];
  /** The scrap that lay there with it, as heaps.ts leaves it. */
  heaps: readonly Heap[];
  /** Whether a part stripped here has paid double: see heaps.ts. */
  assayed: boolean;
  /** Whether a salvage bay's bench has done its one repair. */
  benchUsed: boolean;
  /** The parts a salvage bay offered, in the order of its stands. Empty until you first enter it. */
  offers: readonly string[];
  /** The crates in it that have been hurt, and which of those are broken: see crates.ts. */
  crates: CrateMemory[];
}

/**
 * On the way to another room. The view goes dark, the rooms swap, and the
 * next lights up. Nothing else happens meanwhile.
 */
export interface Transition {
  /** Steps since it began: 0 in the step it does. */
  age: number;
  /** The room it leads to: in the next sector's map when it goes by the lift. */
  readonly to: RoomId;
  /** The wall you leave by, or null by the lift. */
  readonly side: Side | null;
  /** Whether the rooms have swapped, so the view is lighting up again. */
  swapped: boolean;
}

/**
 * What last cost your mech something, for the summary: a bullet, a shell, an
 * enemy's body, or the heat of a core that burns. `enemyId` is whose it was,
 * from enemies.json, or null for heat.
 */
export interface HitCause {
  readonly kind: 'bullet' | 'shell' | 'body' | 'heat';
  readonly enemyId: string | null;
}

/**
 * A boss that has just been destroyed, while it comes apart (plan, Phase 7).
 * Until it has, for `run.bossFallMs`, the fight is not won: its parts, the
 * open doors and the lift come after. Nothing is left that could hurt you.
 */
export interface BossFall {
  readonly enemyId: string;
  /** Where it stood, and which way it faced, in radians. */
  readonly x: number;
  readonly y: number;
  readonly facing: number;
  /** Steps since it was destroyed: 0 in the step it was. */
  age: number;
}

/** What the summary shows, with the seed. */
export interface RunStats {
  /** Steps played, not counting the refit bay or the dark between rooms: 60 a second. */
  steps: number;
  roomsCleared: number;
  kills: number;
  partsFitted: number;
  /** Upgrades made in the refit bay. */
  upgrades: number;
  /** The damage of every hit you took, added up. */
  damageTaken: number;
  /** Enemy bullets that passed close by and missed: see graze.ts. */
  grazes: number;
  /** What cost you the last pip or part, or null before anything has. */
  lastHit: HitCause | null;
  /** The slowest your settings have made enemy bullets at any time in it, as a share of their speed. */
  slowest: number;
}

export interface Run {
  readonly seed: number;
  /** The threat level it is played at, from 0. Its rules are in world.threat. */
  readonly level: number;
  /** The build of builds.json it began with, or null for another. */
  readonly buildId: string | null;
  /** Which of content.sectors this is, from 0. */
  sector: number;
  map: SectorMap;
  /** What is remembered of each of the map's rooms, by id. */
  rooms: RoomState[];
  /** The room you are in. */
  roomId: RoomId;
  phase: RoomPhase;
  /** Steps since the phase began, in this visit: 0 in the step it did. */
  phaseAge: number;
  /** The wall you came in by, or null by the lift. */
  cameBy: Side | null;
  /**
   * A door you were already standing in when you arrived or when it opened.
   * It does nothing until you have stepped off it, or pushed at it a while.
   */
  heldDoor: Side | null;
  /** Steps in a row you have pushed at the held door. */
  doorPush: number;
  /** Steps since you came into this room, the light coming up included: the doors slam at set times in it. */
  sinceEntry: number;
  /** The wall of the last locked door you pushed at in this room, or null for none yet. */
  knockSide: Side | null;
  /** Steps since that knock. It is large before the first, so that one can come at once. */
  knockAge: number;
  readonly waves: Waves;
  /** The boss that is coming apart, or null. */
  fall: BossFall | null;
  /** The lift, once the boss room's fight is won. Null before, and in every other room. */
  lift: Point | null;
  transition: Transition | null;
  /** The scrap you have for upgrades: see works.ts. */
  scrap: number;
  /** How the run ended, or null while it goes on. Nothing moves once it has. */
  ended: 'won' | 'lost' | null;
  readonly stats: RunStats;
  /** What the sector's loot is drawn from: a generator of its own, so only what you kill and carry changes it. */
  loot: Rng;
}

/** The room you are in, on the map. */
export const currentRoom = (run: Run): MapRoom => run.map.rooms[run.roomId];

/** The sector you are in: its name, its floor's colour and the rest. */
export const currentSector = (world: World, run: Run): SectorDef =>
  world.content.sectors[run.sector];

/** The boss of the current fight, for its health bar, or null when there is none. It may still be warming up. */
export const bossOf = (world: World): Enemy | null =>
  world.enemies.find((enemy) => enemy.def.rank === 'boss') ?? null;

/** Which wave has come, from 1, of how many. Null outside a fight. */
export function waveOf({ phase, waves }: Run): { wave: number; of: number } | null {
  if (phase !== 'fighting' || !waves.encounter) return null;
  return { wave: Math.max(1, waves.sent), of: waves.encounter.waves.length };
}

/**
 * How dark the view is, from 0 to 1. Pass how far the present is between the
 * last two steps, 0 to 1, for a smooth fade.
 */
export function darkness(run: Run, settings: Tuning['run'], fraction = 0): number {
  const { transition } = run;
  if (!transition) return 0;
  const age = transition.age + fraction;
  const out = stepsIn(settings.darkOutMs);
  const back = stepsIn(settings.darkInMs);
  if (!transition.swapped) return out > 0 ? Math.min(1, age / out) : 1;
  return back > 0 ? Math.min(1, Math.max(0, 1 - (age - out) / back)) : 0;
}
