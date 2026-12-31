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

/** How high over the yard its feet are as it comes out of the cloud, and as the picture ends. */
const OUT_AT = 1500;
const LEFT = 7;
/** How it slows: 1 would be not at all. */
const SLOWS = 1.42;

/** How high over the yard its feet are. */
export function aboveAt(ms: number, { clear, end, beat }: Cues): number {
  const from = clear - beat;
  return mix(LEFT, OUT_AT, (1 - span(ms, from, end)) ** SLOWS);
}

/** How far it still is behind the yard, for each unit it is over it: it comes down on a slant. */
export const SLANT = 0.42;
