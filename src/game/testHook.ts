import type { Rect } from '../data/schemas';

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
    /** Whether bullets pass through the mech in the last step. */
    readonly invulnerable: boolean;
    /** How far the dash has recharged, 0 to 1. At 1 a press dashes in the next step. */
    readonly dashCharge: number;
  };
  /** The cover blocks the simulation is using now. */
  readonly cover: readonly Rect[];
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
