import type { Dash } from './dash';

/**
 * What an arm does as you dash (Phase 12: its `onDash`): it `fire`s at once,
 * trigger or none, unless it is locked, or its next shot is `ready` at once.
 */
export type OnDash = 'fire' | 'ready';

/** The dash as the arms see it in one step. */
export interface DashNow {
  /** Whether one began in this step. */
  readonly begins: boolean;
}

export const NO_DASH: DashNow = { begins: false };

export const dashNow = (dash: Dash): DashNow => ({ begins: dash.age === 0 });
