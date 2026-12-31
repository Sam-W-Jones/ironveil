import type { Tuning } from '../config/tuning';
import type { DashSettings } from './dash';
import type { DriftSettings } from './drift';
import type { PartOf } from './build';
import type { PlayerSettings } from './player';

/** What a build says of its legs' work besides the legs themselves. */
interface Load {
  /** The share of their speed and their dash that the weight leaves. */
  readonly share: number;
  /** The dashes that other parts add. */
  readonly charges: number;
  readonly offline: boolean;
}

/** How the mech walks and dashes, from its legs. Offline ones are slower at both, and do nothing special. */
export function legStats(
  legs: PartOf<'legs'>,
  { share, charges, offline }: Load,
  tuning: Tuning,
): Pick<PlayerSettings, 'player' | 'dash'> {
  const weak = tuning.offline;
  const slower = offline ? weak.legsSpeedShare : 1;
  const own = legs.dash;
  const dash: DashSettings = {
    ...own,
    distance: own.distance * share,
    cooldownMs: own.cooldownMs * (offline ? weak.legsCooldownScale : 1),
    charges: own.charges + charges,
    gapMs: tuning.parts.dashGapMs,
    bufferMs: tuning.dash.bufferMs,
    // Offline, it is stopped by cover like any other.
    slips: own.slips && !offline,
    folds: own.folds && !offline,
    ...(offline && { land: undefined, ram: undefined, leaves: undefined }),
    ...(offline && { springs: undefined, aimed: undefined, skate: undefined }),
  };
  return {
    player: {
      moveSpeed: legs.moveSpeed * share * slower,
      glide: legs.glide ?? null,
      drift: driftNow(legs.drift, share * slower, offline),
      bodyRadius: tuning.player.bodyRadius,
      hitboxRadius: tuning.player.hitboxRadius,
    },
    dash,
  };
}

/** Drifting legs' numbers. Offline ones are slow, and running into things with them is only that. */
function driftNow(
  drift: DriftSettings | undefined,
  share: number,
  offline: boolean,
): DriftSettings | null {
  if (!drift) return null;
  const topSpeed = drift.topSpeed * share;
  return offline ? { ...drift, topSpeed, fastShare: 1, ram: null } : { ...drift, topSpeed };
}
