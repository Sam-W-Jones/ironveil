import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import type { RoomDef, ThreatRules } from '../data/schemas';
import type { Arena } from './arena';
import type { Build } from './build';
import type { BulletStore } from './bullets';
import type { Crate } from './crates';
import type { Blast } from './blast';
import type { Decoy } from './decoys';
import type { Echo } from './echoes';
import type { Enemy } from './enemies';
import type { Fire } from './fires';
import type { Flow } from './flow';
import type { Field } from './gear';
import type { Graze } from './graze';
import type { BulletGrid } from './grid';
import type { Blow } from './blows';
import type { Impact } from './impacts';
import type { Smoke } from './smoke';
import type { Player } from './player';
import type { Refit } from './refit';
import type { Rng } from './rng';
import type { Run } from './runState';
import type { Floor } from './salvage';
import type { Shell } from './shells';
import type { Sink } from './sinks';
import type { Spawner } from './spawning';
import type { Tally } from './tally';

/**
 * The whole state of one run, or of the sandbox. Everything the game draws is
 * read from here, and only step() changes it, apart from the debug panel's
 * toggle. Tuning and content are passed in rather than imported, so tests can
 * use their own values and the debug panel can change the live ones without
 * affecting any other world.
 */
export interface World {
  /** Steps taken since the world was made. A room reset does not restart it. */
  tick: number;
  readonly rng: Rng;
  /** Only phantoms draw from this one, so that a fight is otherwise the same with exposure or without. */
  readonly phantomRng: Rng;
  readonly tuning: Tuning;
  readonly content: Content;
  /** The room the mech is in: the sandbox's own, or the current room's template in a run. */
  room: RoomDef;
  arena: Arena;
  /** The run, or null in the sandbox: see runState.ts. */
  run: Run | null;
  /** The rules of the threat level the run is played at: see threat.ts. */
  readonly threat: ThreatRules;
  /** Replaced with a fresh mech when the sandbox resets. A run keeps the same one throughout. */
  player: Player;
  /** The build the mech starts with, and gets back whenever the sandbox resets. */
  readonly startBuild: Build;
  readonly enemyBullets: BulletStore;
  readonly playerBullets: BulletStore;
  /** Lobbed shells of both sides in the air, oldest first: see shells.ts. */
  readonly shells: Shell[];
  /** Volleys of yours waiting to be fired again, oldest first: see echoes.ts. */
  readonly echoes: Echo[];
  /** What your heads, back parts and couplings have put in the room: see gear.ts. */
  readonly field: Field;
  /** Floor that burns and mechs of light that your dashes have left, oldest first: see fires.ts and decoys.ts. */
  readonly fires: Fire[];
  readonly decoys: Decoy[];
  /** Points your arms have thrown that draw things in, oldest first: see sinks.ts. */
  readonly sinks: Sink[];
  /** Clouds your dashes have left, and rings of blows your core has just struck, oldest first: see smoke.ts and blast.ts. */
  readonly smoke: Smoke[];
  readonly blasts: Blast[];
  /** The latest near misses, oldest first: see graze.ts. */
  readonly grazes: Graze[];
  /** The crates of this room, broken ones too: see crates.ts. */
  crates: Crate[];
  /** Where shots have just struck something solid, oldest first: see impacts.ts. */
  readonly impacts: Impact[];
  /** What the melee arms have just done to the room, oldest first: see blows.ts. */
  readonly blows: Blow[];
  /** Alive or warming up, oldest first. */
  readonly enemies: Enemy[];
  readonly spawner: Spawner;
  /** The enemies' way round cover to you: see flow.ts. */
  readonly flow: Flow;
  /** The enemy bullets sorted by place, as of the end of the last step. */
  enemyGrid: BulletGrid;
  /** How many enemy bullets stress mode keeps flying; 0 when it is off. Enemies only come from the panel's button then. */
  readonly stress: number;
  /** The debug panel's toggle: while on, enemy bullets and bodies pass through the player, and heat costs no armour. */
  invulnerable: boolean;
  /** Scratch space for searching the grid, as long as the enemy store. */
  readonly found: Int32Array;
  /** Counts of shots, hits, kills and the like so far, for the sound and the stage. */
  readonly tally: Tally;
  /** Parts on the floor: see salvage.ts. */
  readonly floor: Floor;
  /** The refit screen, while it is open: the game waits. See refit.ts. */
  refit: Refit | null;
  /** Scratch space for the enemies killed in a step. */
  readonly dead: Enemy[];
}

export interface WorldOptions {
  readonly seed: number;
  readonly tuning: Tuning;
  readonly content: Content;
  /**
   * A run of sectors and rooms, or the sandbox: one room, room.json, where
   * enemies keep coming. The sandbox when left out.
   */
  readonly mode?: 'run' | 'sandbox';
  /** See stress.ts. Off when left out. It is for the sandbox. */
  readonly stress?: number;
  /** The debug toggle's starting state: on in stress mode, off otherwise. */
  readonly invulnerable?: boolean;
  /** The build to start with. The content's default build when left out. */
  readonly build?: Build;
  /** Which of builds.json that is, for the record. Left out for one that is none of them. */
  readonly buildId?: string | null;
  /** The threat level a run is played at. 0, with no rule added, when left out. */
  readonly level?: number;
}
