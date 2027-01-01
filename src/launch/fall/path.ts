import { mix, span } from '../curve';
import { HIGH } from '../sky';
import type { Cues } from '../timeline';

/** How far the fall has come, from the time alone. */

/** How high over the planet its cloud is as the camera comes into it, by the planet's radius. */
const LOWEST = 0.0034;

/** How high over the planet it is, by the planet's radius. What is below grows ever faster: slowly at the top, and then all at once. */
export const highAt = (ms: number, { tip, cloud, beat }: Cues): number =>
  HIGH * (LOWEST / HIGH) ** (span(ms, tip, cloud + beat * 0.6) ** 1.9);

/** How much of the sky a planet takes from so high over it: its radius as an angle, in degrees. */
export const sizeFrom = (high: number): number => (Math.asin(1 / (1 + high)) * 180) / Math.PI;

/** How fast it goes down through the cloud, in model units for each beat. */
export const SINKS = 190;

/** How high over the yard its feet are as it comes into the thick of the cloud, as it begins to brake, and as the picture ends: the first landing (scenes.json) takes it up there. */
const OUT_AT = 1500;
const BRAKES_AT = 150;
/** How fast it still goes at first under the cloud, beside what it would need to come so far evenly: it gathers speed from there on. */
const SLOWEST = 0.6;
export const LEFT = 42;
/** How much of its fall it still has as the picture ends, beside what it would need to come down there evenly. */
const STILL_FALLS = 0.36;

/** How high over the yard its feet are: faster and faster down to where it brakes, late and hard, and from that speed slower and slower. */
export function aboveAt(ms: number, { clear, brake, end, beat }: Cues): number {
  const from = clear - beat;
  const t = span(ms, from, brake);
  if (ms < brake) return mix(OUT_AT, BRAKES_AT, SLOWEST * t + (1 - SLOWEST) * t * t);
  const pace = ((OUT_AT - BRAKES_AT) * (2 - SLOWEST)) / (brake - from);
  // The burn takes hold at the speed it finds.
  const slows = Math.max(
    1,
    ((pace * (end - brake)) / (BRAKES_AT - LEFT) - STILL_FALLS) / (1 - STILL_FALLS),
  );
  const rest = 1 - span(ms, brake, end);
  return LEFT + (BRAKES_AT - LEFT) * mix(rest ** slows, rest, STILL_FALLS);
}

/** How far it still is behind the yard, for each unit it is over it: it comes down on a slant. */
export const SLANT = 0.42;
