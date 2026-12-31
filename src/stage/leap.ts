import type { Point } from '../data/schemas';
import { slipBody } from '../sim/body';
import { stepsIn } from '../sim/time';
import type { Moment } from './moment';

/** A jump under way, as the dash of some legs is (Phase 12: a dash's `aimed`). */
export interface Leap {
  /** How far through it is, from 0 to 1. */
  readonly done: number;
  /** How high over the floor the mech is, in pixels. */
  readonly height: number;
  /** Where it comes down. */
  readonly to: Point;
}

/** The jump of this moment, or null with none. The height is only for show: nothing reaches the mech anywhere on the way. */
export function leapOf({ world, stats, tuning, alpha }: Moment): Leap | null {
  const { dash, x, y } = world.player;
  if (!stats.dash.aimed || dash.age === null || dash.reach === null) return null;
  const steps = Math.max(1, stepsIn(stats.dash.durationMs));
  // The step that is being drawn is the one that began `age` steps after the press.
  const done = (dash.age + alpha) / steps;
  if (done >= 1) return null;
  const left = dash.reach * (1 - Math.min(1, (dash.age + 1) / steps));
  // Against an outer wall it falls short, as the mech does.
  const to = { x, y };
  slipBody(to, dash.dirX * left, dash.dirY * left, stats.player.bodyRadius, world.arena);
  return {
    done,
    height: tuning.gear.leapRise * Math.sin(Math.PI * done),
    to,
  };
}
