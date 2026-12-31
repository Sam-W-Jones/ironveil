import { createBackGear, type BackGear } from './gear';
import { createAegis, isAegisGrace, takeOnAegis, type Aegis } from './aegis';
import type { BackStats } from './partStats';
import { createPulse, type Pulse } from './pulse';
import { createRush, isRushGrace, type Rush } from './rush';
import { GEAR_SLOTS, perSlot, type GearSlot, type PerSlot } from './slots';
import { enemyPace } from './stillness';
import { createVent, type Vent } from './vent';

/**
 * What the back parts are doing, for each slot that may hold one. A mech has
 * one on its back, but some cores take more (Phase 12), and then each has its
 * own recharge and Q uses every one that is ready.
 */
export interface Back {
  /** The part's pulse, if it has one: see pulse.ts. */
  readonly pulse: Pulse;
  /** The same for a vent, and for an aegis: see vent.ts and aegis.ts. */
  readonly vent: Vent;
  readonly aegis: Aegis;
  /** The same for a stillness: see stillness.ts. */
  readonly still: Pulse;
  /** The same for a rush: see rush.ts. */
  readonly rush: Rush;
  /** What the back parts of Phase 12 remember: see gear.ts. */
  readonly gear: BackGear;
}

export const createBacks = (): PerSlot<Back> =>
  perSlot(() => ({
    pulse: createPulse(),
    vent: createVent(),
    aegis: createAegis(),
    still: createPulse(),
    rush: createRush(),
    gear: createBackGear(),
  }));

/** Whether any aegis is up. */
export const isAegisUp = (backs: PerSlot<Back>): boolean =>
  GEAR_SLOTS.some((slot) => backs[slot].aegis.up !== null);

/** Lets the first aegis that is up round the mech take a hit. Returns its slot, or null if none did. */
export const takeOnBacks = (
  backs: PerSlot<Back>,
  settings: PerSlot<Pick<BackStats, 'aegis'>>,
): GearSlot | null =>
  // A dome stands on the floor, and is no shield to whoever has left it.
  GEAR_SLOTS.find((slot) => !settings[slot].aegis?.dome && takeOnAegis(backs[slot].aegis)) ?? null;

/** Whether an aegis has just taken a hit, or a rush just arrived, and still keeps the mech from the next. */
export const isBackGrace = (
  backs: PerSlot<Back>,
  settings: PerSlot<Pick<BackStats, 'aegis' | 'rush'>>,
): boolean =>
  GEAR_SLOTS.some(
    (slot) =>
      isAegisGrace(backs[slot].aegis, settings[slot].aegis) ||
      isRushGrace(backs[slot].rush, settings[slot].rush),
  );

/** The share of their speed enemy bullets and shells move at in the coming step. Of several stillnesses the slowest holds. */
export const bulletPace = (
  backs: PerSlot<Back>,
  settings: PerSlot<Pick<BackStats, 'stillness'>>,
): number =>
  Math.min(...GEAR_SLOTS.map((slot) => enemyPace(backs[slot].still, settings[slot].stillness)));
