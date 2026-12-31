import type { Tuning } from '../config/tuning';
import { trembling } from './acting';
import { shiver, shock, smooth, span, wander } from './curve';
import type { Point } from './view';
import type { Cues } from './timeline';

/** How far everything that strikes or strains throws the camera off its aim, in degrees: across, up, and leaning. */
export function shakeAt(
  ms: number,
  seconds: number,
  cues: Cues,
  look: Tuning['launchCamera'],
): Point {
  const { shots, touch, lockLeft, lockRight, fire, muzzle, vent, burn, clear, brake, beat } = cues;
  if (look.shake <= 0) return [0, 0, 0];
  const blow = (at: number, size: number, over: number): number => size * shock(ms, at, over, 24);
  const kick =
    blow(touch, look.landKick, 620) +
    blow(lockLeft, look.lockKick, 420) +
    blow(lockRight, look.lockKick * 1.15, 420) +
    blow(vent, look.lockKick * 0.5, 380) +
    blow(fire, look.fireKick, 560) +
    blow(fire + 190, look.fireKick * 0.8, 300) +
    blow(muzzle + beat, look.fireKick * 0.8, 420) +
    blow(brake, look.fireKick * 0.45, 620);
  const riding =
    ms >= shots.ride.from && ms < shots.ride.to
      ? look.rideShake * (0.6 + 0.6 * span(ms, shots.ride.from, shots.ride.to))
      : 0;
  // The air it falls through: thicker and thicker down to the cloud, and less of it under that.
  const thick =
    smooth(span(ms, burn, burn + beat * 1.5)) - 0.6 * smooth(span(ms, clear, clear + beat));
  const strain = look.tremble * trembling(ms, cues) + riding + look.buffet * thick;
  const all = (kick + strain) * look.shake;
  const held = 0.06 * look.shake;
  return [
    shiver(seconds, 11, look.shiverRate) * all + wander(seconds, 1) * held,
    shiver(seconds, 12, look.shiverRate) * all + wander(seconds, 2) * held,
    shiver(seconds, 13, look.shiverRate) * all * 0.8 + wander(seconds, 3) * held,
  ];
}
