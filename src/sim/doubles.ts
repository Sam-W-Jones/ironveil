import type { PatternDef, Point, Rect } from '../data/schemas';
import { armMuzzle } from './arms';
import { settleBody } from './body';
import type { MechStats } from './build';
import { hitScale } from './drift';
import { fireVolley } from './patterns';
import type { Player } from './player';
import { GEAR_SLOTS, type GearSlot } from './slots';
import { isSweeping, strikeArc, cutBullets } from './sweep';
import { STEPS_PER_SECOND } from './time';
import type { GunSettings } from './weapon';
import type { World } from './world';

/**
 * Another mech across the room (Phase 12: a back part's `opposite`). It stands
 * where yours would in a mirror held to the middle of the room, moves and
 * dashes as yours does, points where you point, and fires and sweeps when you
 * do, at a share of the damage. What would hit you hits it as well, and costs
 * your armour: see playerHits.ts. Nothing aims at it.
 *
 * It keeps out of cover, so it can be a little off its place while cover stands
 * there. A second part of the kind makes a second mech, over against you left
 * to right, and a third one top to bottom.
 */
export interface Double {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  /** The way it points, in radians. */
  aim: number;
}

export interface OppositeSettings {
  /** What its shots and blows do, as a share of yours. */
  readonly damageShare: number;
}

/** Which way each one is over against you: 1 for a side it is mirrored to. */
const WAYS = [
  { x: 1, y: 1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
];

const oppositesOf = (stats: MechStats): OppositeSettings[] =>
  GEAR_SLOTS.flatMap((slot) => stats.backs[slot].opposite ?? []);

/** Where the double of each kind belongs, before cover has its say. */
function placeOf({ x, y }: Point, floor: Rect, way: Point): Point {
  return {
    x: way.x ? 2 * floor.x + floor.w - x : x,
    y: way.y ? 2 * floor.y + floor.h - y : y,
  };
}

/** Moves and turns them for one step, once you have moved. One that has just come is at its place at once. */
export function stepDoubles(world: World, stats: MechStats, aimAt: Point | null): void {
  const { player, arena, tuning } = world;
  const { doubles } = player.strange;
  const count = Math.min(oppositesOf(stats).length, WAYS.length);
  doubles.length = Math.min(doubles.length, count);
  const { bodyRadius } = stats.player;
  const moved = Math.hypot(player.x - player.prevX, player.y - player.prevY);
  for (let k = 0; k < count; k++) {
    const place = placeOf(player, arena.floor, WAYS[k]);
    settleBody(place, bodyRadius, arena);
    let double = doubles[k];
    if (!double) {
      double = { ...place, prevX: place.x, prevY: place.y, aim: player.aim };
      doubles.push(double);
    }
    double.prevX = double.x;
    double.prevY = double.y;
    const dx = place.x - double.x;
    const dy = place.y - double.y;
    const far = Math.hypot(dx, dy);
    // As fast as you go, and a little faster while cover has kept it off its place.
    const most = moved + tuning.strange.doubleCatchUp / STEPS_PER_SECOND;
    const share = far > most ? most / far : 1;
    double.x += dx * share;
    double.y += dy * share;
    double.aim = aimAt ? Math.atan2(aimAt.y - double.y, aimAt.x - double.x) : player.aim;
  }
}

/** Leaves them where they are for a step, as while you are down. */
export function holdDoubles({ strange }: Player): void {
  for (const double of strange.doubles) {
    double.prevX = double.x;
    double.prevY = double.y;
  }
}

/** Fires a volley of yours again from each of them. `after` is told which of them fired what is newest among your bullets. */
export function fireDoubles(
  world: World,
  stats: MechStats,
  slot: GearSlot,
  shot: { readonly pattern: PatternDef; readonly volley: number; readonly damage: number },
  settings: GunSettings,
  aimAt: Point | null,
  after: (who: number, from: number) => void,
): void {
  const { player, playerBullets, arena, rng, shells, tuning } = world;
  const opposites = oppositesOf(stats);
  player.strange.doubles.forEach((double, k) => {
    const muzzle = armMuzzle(double, slot, aimAt, settings, tuning.arms);
    const damage = shot.damage * (opposites[k]?.damageShare ?? 1);
    const from = playerBullets.count;
    const sky = { shells, side: 'player' } as const;
    fireVolley(shot.pattern, shot.volley, damage, muzzle, playerBullets, arena, rng, sky);
    after(k + 1, from);
  });
}

/** Sweeps their blades with yours. An enemy that one of you has cut, the other does not cut again. Returns how many they hurt. */
export function sweepDoubles(world: World, stats: MechStats): number {
  const { player, enemies, arena, tuning, tally, enemyBullets } = world;
  const opposites = oppositesOf(stats);
  let hits = 0;
  player.strange.doubles.forEach((double, k) => {
    for (const slot of GEAR_SLOTS) {
      const settings = stats.guns[slot]?.sweep;
      const { sweep } = player.weapon.guns[slot];
      if (!settings || !isSweeping(sweep, settings)) continue;
      const { x, y, aim } = double;
      const arc = { x, y, reach: settings.radius, heading: aim, half: settings.half };
      const share = (opposites[k]?.damageShare ?? 1) * hitScale(player, stats);
      hits += strikeArc(
        ...([enemies, arc, settings.damage * share] as const),
        ...([sweep.struck, arena, tuning.enemies] as const),
      );
      if (settings.cuts) tally.cuts += cutBullets(enemyBullets, arc);
    }
  });
  return hits;
}
