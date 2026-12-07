import type { Rect } from '../data/schemas';

/** One bullet, as the test hook reports it. */
export interface BulletState {
  readonly x: number;
  readonly y: number;
  /** Where the last step started. */
  readonly prevX: number;
  readonly prevY: number;
  readonly radius: number;
}

/**
 * What the browser tests can read from a running game, through
 * window.ironveil.state(). It is a copy, so a test cannot change the game.
 */
export interface TestState {
  readonly tick: number;
  readonly player: {
    readonly x: number;
    readonly y: number;
    /** Where the last step started. */
    readonly prevX: number;
    readonly prevY: number;
    readonly aim: number;
    /** Whether the last step was part of a dash. */
    readonly dashing: boolean;
    /** Whether enemy bullets pass through the mech: in a dash, or in stress mode. */
    readonly invulnerable: boolean;
    /** How far the dash has recharged, 0 to 1. At 1 a press dashes in the next step. */
    readonly dashCharge: number;
  };
  /** The cover blocks the simulation is using now. */
  readonly cover: readonly Rect[];
  readonly bullets: {
    /** How many enemy bullets, and how many of yours, are alive. */
    readonly enemy: number;
    readonly player: number;
    /** How many enemy bullets stress mode keeps flying; 0 when it is off. */
    readonly stress: number;
    /** Up to 32 enemy bullets, for tests that look at one. */
    readonly firstEnemy: readonly BulletState[];
  };
  /** The camera's top-left corner in the room, and the view's size, in game pixels. */
  readonly camera: {
    readonly scrollX: number;
    readonly scrollY: number;
    readonly width: number;
    readonly height: number;
  };
}

declare global {
  interface Window {
    ironveil?: { state(): TestState | null };
  }
}

/** Puts the read-only test hook on the window. */
export function exposeTestHook(state: () => TestState | null): void {
  window.ironveil = { state };
}
