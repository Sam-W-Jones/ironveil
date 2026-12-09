import type { Rect } from '../data/schemas';
import type { Build, MechStats } from '../sim/build';
import type { FrameLog } from './frameStats';
import type { SoundState } from './gameAudio';

/** One bullet, as the test hook reports it. */
export interface BulletState {
  readonly x: number;
  readonly y: number;
  /** Where the last step started. */
  readonly prevX: number;
  readonly prevY: number;
  readonly radius: number;
}

/** One enemy, as the test hook reports it. */
export interface EnemyState {
  /** Its type's id in enemies.json. */
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  /** In radians, like the player's aim. */
  readonly facing: number;
  /** Steps since it appeared: 0 in the step it did. */
  readonly age: number;
  /** False while it warms up: it cannot act, hurt or be hurt. */
  readonly active: boolean;
  /** Health left. */
  readonly health: number;
}

/**
 * What the browser tests can read from a running game, through
 * window.ironveil.state(). It is a copy, so a test cannot change the game.
 */
export interface TestState {
  readonly tick: number;
  /** The renderer Phaser chose: 'WebGL', 'Canvas', or 'starting' before it boots. */
  readonly renderer: string;
  /** The part id in each slot, or null where a slot is empty. */
  readonly build: Build;
  /** The mech's numbers, from its parts and tuning.ts: its speed, dash, armour, heat and gun. */
  readonly mech: MechStats;
  readonly player: {
    readonly x: number;
    readonly y: number;
    /** Where the last step started. */
    readonly prevX: number;
    readonly prevY: number;
    readonly aim: number;
    /** Whether the last step was part of a dash. */
    readonly dashing: boolean;
    /**
     * Whether enemy bullets pass through the mech: early in a dash, after a
     * hit, while down, or by the debug toggle.
     */
    readonly invulnerable: boolean;
    /** Armour pips left. */
    readonly pips: number;
    /** Whether the mech lost its last pip and the room is about to reset. */
    readonly down: boolean;
    /** How far the dash has recharged, 0 to 1. At 1 a press dashes in the next step. */
    readonly dashCharge: number;
  };
  readonly weapon: {
    /** From 0 to the heat capacity. */
    readonly heat: number;
    /** Whether an overheat has locked the gun. */
    readonly overheated: boolean;
    /** Steps since the last shot, or null before the first. */
    readonly sinceShot: number | null;
    /** How charged each arm is, from 0 to 1: always 0 for an arm that does not charge. */
    readonly charge: { readonly leftArm: number; readonly rightArm: number };
  };
  /** Whether the debug panel's invulnerability toggle is on. */
  readonly invulnerableToggle: boolean;
  /** The cover blocks the simulation is using now. */
  readonly cover: readonly Rect[];
  readonly bullets: {
    /** How many enemy bullets, and how many of yours, are alive. */
    readonly enemy: number;
    readonly player: number;
    /** How many enemy bullets stress mode keeps flying; 0 when it is off. */
    readonly stress: number;
    /** Up to 32 bullets of each side, for tests that look at one. */
    readonly firstEnemy: readonly BulletState[];
    readonly firstPlayer: readonly BulletState[];
  };
  /** Every enemy, alive or warming up, oldest first. */
  readonly enemies: readonly EnemyState[];
  /** The bursts now showing where enemies died: each one's centre, and the dead enemy's radius. */
  readonly bursts: readonly { readonly x: number; readonly y: number; readonly radius: number }[];
  /** Whether sound has started, the mute and volume, and how many sounds played or were skipped. */
  readonly sound: SoundState;
  /** The camera's top-left corner in the room, and the view's size, in game pixels. */
  readonly camera: {
    readonly scrollX: number;
    readonly scrollY: number;
    readonly width: number;
    readonly height: number;
  };
}

/**
 * The read-only test hook: the game's state, and the times of its last
 * `count` frames, or as many as it keeps (tuning.debug.frameLog).
 */
export interface TestHook {
  state(): TestState | null;
  frames(count: number): FrameLog;
}

declare global {
  interface Window {
    ironveil?: TestHook;
  }
}

/** Puts the test hook on the window. */
export function exposeTestHook(hook: TestHook): void {
  window.ironveil = hook;
}
