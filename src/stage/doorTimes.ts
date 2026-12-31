import type { Side } from '../sim/map';

/**
 * Where the two bars of a slamming door are, from 0 (in their posts) to 1
 * (meeting), `ms` after they set off. They are let go and fall together as a
 * spring does, so they start slowly, meet hard at `meetMs`, and a little past
 * that overshoot and settle: `damping` of 1 would have no overshoot, and 0.6
 * about a tenth of the way.
 */
export function slamPosition(ms: number, meetMs: number, damping: number): number {
  if (ms <= 0) return 0;
  const zeta = Math.min(0.99, Math.max(0.05, damping));
  const rise = Math.max(1, meetMs) / 1000;
  // The time to first reach 1 is (pi - acos zeta) / the damped rate.
  const damped = (Math.PI - Math.acos(zeta)) / rise;
  const natural = damped / Math.sqrt(1 - zeta * zeta);
  const decay = zeta * natural;
  const t = ms / 1000;
  return (
    1 - Math.exp(-decay * t) * (Math.cos(damped * t) + (decay / damped) * Math.sin(damped * t))
  );
}

/** The order a room's doors slam in: the one you came by first, then the rest in the order of the sides. */
export function slamRank(side: Side, cameBy: Side | null, sides: readonly Side[]): number {
  const order =
    cameBy !== null && sides.includes(cameBy)
      ? [cameBy, ...sides.filter((s) => s !== cameBy)]
      : sides;
  return order.indexOf(side);
}

/**
 * How hard a door that has been pushed at rattles, `ms` after the push, from
 * -1 to 1: a few quick swings that die away over `knockMs`. 0 once it is over.
 */
export function rattleOf(ms: number, knockMs: number): number {
  if (ms < 0 || ms >= knockMs || knockMs <= 0) return 0;
  const share = ms / knockMs;
  return (1 - share) ** 2 * Math.sin(share * Math.PI * 7);
}

/** How much a push still shows, from 1 at the push to 0 at `knockMs`. */
export function flareOf(ms: number, knockMs: number): number {
  return ms < 0 || ms >= knockMs || knockMs <= 0 ? 0 : (1 - ms / knockMs) ** 2;
}
