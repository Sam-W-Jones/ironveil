import type { Point } from '../data/schemas';
import type { BulletStore } from './bullets';
import { fireBurst } from './bursts';
import type { Enemy } from './enemy';
import { hurtNear } from './enemyHits';
import { flare } from './gear';
import type { Sky } from './shells';
import type { Sink } from './sinks';
import type { World } from './world';

/**
 * Bursts held in a point that draws things in (Phase 12: what a coupling sets
 * as a sink's `bursts`). What would burst in reach of an open point of yours is
 * drawn into it instead, and when it lets go all of them go off from its middle,
 * so many times over.
 */
export interface CollapseSettings {
  readonly holds: number;
  readonly times: number;
}

/** One burst: a pattern, with the way it was headed and which arm's it is (see setMaker), or a blow all round. */
export type Burst =
  | { readonly id: string; readonly heading: number; readonly hard: number; readonly maker: number }
  | { readonly radius: number; readonly damage: number };

/** Draws a burst at a place into an open point there. Returns whether one took it. */
export function drawBurst(world: World, at: Point, burst: Burst): boolean {
  const sink = world.sinks.find(({ x, y, flight, bursts, settings }) => {
    const holds = settings.bursts?.holds ?? 0;
    if (flight > 0 || bursts.length >= holds) return false;
    return Math.hypot(x - at.x, y - at.y) < settings.radius;
  });
  if (!sink) return false;
  sink.bursts.push(burst);
  const [dx, dy] = [sink.x - at.x, sink.y - at.y];
  flare(world, 'gather', at, Math.hypot(dx, dy), Math.atan2(dy, dx));
  return true;
}

/** Draws in what of your bullets has ended there, before it bursts. */
export function drawEnds(world: World): void {
  if (!world.sinks.some(({ settings }) => settings.bursts)) return;
  const { ends, burstIds } = world.playerBullets;
  let kept = 0;
  for (let k = 0; k < ends.count; k++) {
    const at = { x: ends.x[k], y: ends.y[k] };
    const own = { heading: ends.heading[k], hard: ends.hard[k], maker: ends.origin[k] };
    if (drawBurst(world, at, { id: burstIds[ends.burst[k]], ...own })) continue;
    moveEnd(ends, k, kept);
    kept += 1;
  }
  ends.count = kept;
}

function moveEnd(ends: BulletStore['ends'], from: number, to: number): void {
  if (from === to) return;
  for (const column of [ends.x, ends.y, ends.heading, ends.burst, ends.origin, ends.hard]) {
    column[to] = column[from];
  }
}

/** The point has let go: all it held goes off. Returns how many enemies the blows hurt. */
export function letBurst(world: World, { x, y, bursts, settings }: Sink, near: Enemy[]): number {
  const { playerBullets, arena, rng, shells } = world;
  const times = settings.bursts?.times ?? 0;
  if (bursts.length === 0 || times === 0) return 0;
  const sky: Sky = { shells, side: 'player' };
  let hits = 0;
  for (let round = 0; round < times; round++) {
    for (const [k, burst] of bursts.entries()) {
      if ('radius' in burst) {
        hits += hurtNear(near, x, y, burst.radius, burst.damage);
        continue;
      }
      const { id, heading, hard, maker } = burst;
      // Each a little further round, so that no two of one kind lie on each other.
      const way = heading + (round * bursts.length + k) * GOLDEN;
      playerBullets.maker = maker;
      fireBurst(playerBullets, id, x, y, way, near, arena, rng, null, sky, hard);
    }
  }
  playerBullets.maker = -1;
  flare(world, 'collapse', { x, y }, settings.letGo.radius * 1.5);
  return hits;
}

/** The turn that spreads any number of things evenly, in radians. */
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
