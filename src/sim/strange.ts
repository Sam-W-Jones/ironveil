import { createHand, type Hand } from './hands';
import type { Double } from './doubles';
import { createIntake, type Intake } from './intake';
import { createPulse, type Pulse } from './pulse';
import { createCover, type Cover } from './relief';
import { perSlot, type PerSlot } from './slots';
import type { Point } from '../data/schemas';

/**
 * What the strange parts of Phase 12 keep from step to step, all of it on the
 * mech, so that a run in progress is saved with it. A mech without such a part
 * keeps it empty, and nothing here then changes anything.
 */
export interface Strange {
  /** Where a dash that folds has marked the floor, or null with none: see fold.ts. */
  mark: Point | null;
  /** The enemies run into at speed, and for how many steps each is not hurt by it again: see drift.ts. */
  readonly rammed: { readonly id: number; left: number }[];
  /** The mechs across the room: see doubles.ts. */
  readonly doubles: Double[];
  /** What a head has taken in: see intake.ts. */
  readonly intake: Intake;
  /** For an arm in each slot that is a hand of its own: see hands.ts. */
  readonly hands: PerSlot<Hand>;
  /** For a back part in each slot that changes places: see exchange.ts. */
  readonly exchanges: PerSlot<Pulse>;
  /** Where you stood before you last changed places, and how many steps ago: for the drawing. */
  left: { readonly x: number; readonly y: number; age: number } | null;
  /** Whether the first of the mechs across the room stands in for you: see relief.ts. */
  readonly cover: Cover;
  /** Where you point, for the drawing, while a part goes by it. Null with none that does. */
  aimAt: Point | null;
}

export const createStrange = (): Strange => ({
  mark: null,
  rammed: [],
  doubles: [],
  intake: createIntake(),
  hands: perSlot(createHand),
  exchanges: perSlot(createPulse),
  left: null,
  cover: createCover(),
  aimAt: null,
});

/** Forgets what belongs to the room the mech has just left. What is in its head goes with it. */
export function leaveRoom(strange: Strange): void {
  strange.mark = null;
  strange.rammed.length = 0;
  strange.doubles.length = 0;
  strange.left = null;
  strange.cover.left = 0;
}
