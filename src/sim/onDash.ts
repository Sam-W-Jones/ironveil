import { dashShare, type Dash, type DashSettings } from './dash';

/**
 * What an arm does as you dash (Phase 12: its `onDash`): it `fire`s at once,
 * trigger or none, or it has its full `charge` for as long as the dash lasts
 * and the trigger is held. An overheat stops both.
 */
export type OnDash = 'fire' | 'charge';

/** The dash as the arms see it in one step. */
export interface DashNow {
  /** Whether one began in this step. */
  readonly begins: boolean;
  /** Whether one is under way. */
  readonly lasts: boolean;
}

export const NO_DASH: DashNow = { begins: false, lasts: false };

export const dashNow = (dash: Dash, settings: DashSettings): DashNow => ({
  begins: dash.age === 0,
  lasts: dashShare(dash, settings) > 0,
});
