import type { Point } from '../data/schemas';
import type { MechStats } from './build';
import { MAX_DECOYS } from './limits';
import { hiddenAt } from './smoke';
import { stepsIn } from './time';
import type { World } from './world';

/**
 * A mech of light (Phase 12), as a dash may leave where it began: for as long
 * as it stands, enemies go for it and aim at it in your place, and so do the
 * bullets of theirs that turn. Of several, the newest. Nothing hits it, and
 * what comes through it may still hit you.
 */
export interface Decoy extends Point {
  /** The way the mech was aiming, in radians. */
  readonly aim: number;
  /** Steps since it was left, and the age it is gone at. */
  age: number;
  readonly steps: number;
}

/** Leaves one where a dash that does so has just begun. */
export function leaveDecoy({ player, decoys }: World, stats: MechStats): void {
  const { leaves } = stats.dash;
  if (leaves?.what !== 'decoy' || player.dash.age !== 0) return;
  if (decoys.length >= MAX_DECOYS) decoys.shift();
  const { prevX: x, prevY: y, aim } = player;
  decoys.push({ x, y, aim, age: 0, steps: stepsIn(leaves.ms) });
}

/** Ages them, and takes away those that are over. */
export function ageDecoys({ decoys }: World): void {
  let kept = 0;
  for (const decoy of decoys) {
    decoy.age += 1;
    if (decoy.age >= decoy.steps) continue;
    decoys[kept] = decoy;
    kept += 1;
  }
  decoys.length = kept;
}

/** What the enemies go for and aim at: the newest decoy, the place you went into smoke at, or you. */
export const quarryOf = (world: World): Point =>
  world.decoys.at(-1) ?? hiddenAt(world) ?? world.player;
