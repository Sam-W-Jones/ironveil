import type { Tuning } from '../config/tuning';
import type { FlightSettings } from './flightwork';

const RADIANS = Math.PI / 180;

/** The debug panel's flight numbers in a model's own units, for a mech drawn `scale` pixels to the unit. */
export function flightSettings(
  { flight }: Pick<Tuning, 'flight'>,
  scale: number,
  dashing: boolean,
): FlightSettings {
  return {
    rise: flight.risePx / scale,
    lean: (dashing ? flight.dashLeanDeg : flight.leanDeg) * RADIANS,
    leanTime: flight.leanMs / 1000,
    trail: Math.min(80, flight.trailDeg * (dashing ? 1.35 : 1)) * RADIANS,
    trailTime: flight.trailMs / 1000,
    settle: flight.settle,
    bob: flight.bobPx / scale,
    drift: flight.driftPx / scale,
    bobTime: flight.bobMs / 1000,
    liftTime: flight.liftMs / 1000,
  };
}
