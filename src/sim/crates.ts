import type { Rect } from '../data/schemas';
import type { Arena } from './arena';
import type { World } from './world';

/**
 * Crates (plan, Phase 9): cover that gives way. A crate is solid until it has
 * taken enough damage from either side's shots. What was behind it is open
 * from then on, and stays so when you come back to the room.
 */

/** One crate of the room you are in. A broken one is kept, for the stage to show it coming apart. */
export interface Crate {
  /** Its place in the room's data, by which a run remembers that it is broken. */
  readonly index: number;
  /** While it stands, the very block that is in the arena. */
  readonly rect: Rect;
  damage: number;
  /** Steps since something last hit it, or null before anything has. */
  sinceHit: number | null;
  /** Steps since it broke, or null while it stands. One that was broken when you came in is not in the list. */
  sinceBroken: number | null;
}

/** The crates that stand in a room just laid out, none of them hit yet. */
export function cratesOf(arena: Arena, broken: readonly number[]): Crate[] {
  const standing = arena.crates.length + broken.length;
  const indices = Array.from({ length: standing }, (_, i) => i).filter((i) => !broken.includes(i));
  return arena.crates.map((rect, i) => ({
    index: indices[i],
    rect,
    damage: 0,
    sinceHit: null,
    sinceBroken: null,
  }));
}

/** The crates of the room you are in that are broken, by their place in its data. The sandbox forgets them. */
export const brokenIn = ({ run }: World): readonly number[] =>
  run ? run.rooms[run.roomId].broken : [];

/** Ages what the stage shows of them, at the end of a step. */
export function ageCrates({ crates }: World): void {
  for (const crate of crates) {
    if (crate.sinceHit !== null) crate.sinceHit += 1;
    if (crate.sinceBroken !== null) crate.sinceBroken += 1;
  }
}
