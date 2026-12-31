import type { MechStats } from './build';
import { placeDoubles } from './doubles';
import type { ExchangeSettings } from './exchange';
import { flare } from './gear';
import type { Player } from './player';
import { stepsIn } from './time';
import type { World } from './world';

/**
 * Changing over with your own mech across the room (Phase 12: what a coupling
 * sets as an exchange's `relief`). Q puts you where it stands, and so it where
 * you stood, and for a while the next hit on either of you is its to take, and
 * costs nothing.
 */
export interface Cover {
  /** Steps it still stands in for you, or 0. */
  left: number;
  /** Steps nothing hits you for, since it took one. */
  spared: number;
}

export const createCover = (): Cover => ({ left: 0, spared: 0 });

/** One step of it. It ends with the mech that gives it. */
export function stepCover({ strange }: Player): void {
  const { cover, doubles } = strange;
  cover.spared = Math.max(0, cover.spared - 1);
  cover.left = doubles.length > 0 ? Math.max(0, cover.left - 1) : 0;
}

/** You have just stood down where the first of them was: it is where you were, and stands in for you. */
export function relieve(
  world: World,
  stats: MechStats,
  { coverMs }: NonNullable<ExchangeSettings['relief']>,
): void {
  const { strange } = world.player;
  placeDoubles(world, stats);
  strange.cover.left = Math.ceil(stepsIn(coverMs));
  flare(world, 'relieve', strange.doubles[0], stats.player.bodyRadius * 2.4);
}

/** Lets it take a hit, if it stands in for you. Returns whether it did, and so whether you were spared. */
export function takeOnDouble(world: World, stats: MechStats): boolean {
  const { cover, doubles } = world.player.strange;
  if (cover.left <= 0 || doubles.length === 0) return false;
  cover.left = 0;
  cover.spared = Math.ceil(stepsIn(stats.armour.hitInvulnMs));
  flare(world, 'covered', doubles[0], stats.player.bodyRadius * 4);
  return true;
}

/** Whether it has just taken one, and the rest of what came with it does no harm either. */
export const isSpared = ({ strange }: Player): boolean => strange.cover.spared > 0;
