import type { PatternDef, Point, Rect } from '../data/schemas';
import { settleBody } from './body';
import type { MechStats } from './build';
import { sweepReach } from './edge';
import { hitScale } from './hitScale';
import { landed } from './meleeHit';
import { fireVolley, type Muzzle } from './patterns';
import type { Player } from './player';
import { GEAR_SLOTS } from './slots';
import { isSweeping, strikeArc, cutBullets } from './sweep';
import { STEPS_PER_SECOND } from './time';
import { turnBack } from './turned';
import type { World } from './world';

/**
 * Another mech across the room (Phase 12: a back part's `opposite`). It stands
 * where yours would in a mirror held to the middle of the room, moves and
 * dashes as yours does, points where you point, and fires when you do, at a
 * share of the damage: its drones at what yours have found, and what you have
 * painted from where it stands. It sweeps, strikes with a pile driver and
 * brings a maul down with you too, for no guard. What there is one of in the
 * room is yours alone: a swung weight, a saw, a hook, a hand, a thrown point,
 * the place where two beams cross.
 * What would hit you hits it as well, and costs your armour: see playerHits.ts.
 * Nothing aims at it.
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

/** The way the one that is `k`th goes while you go this way. */
export const mirrored = (k: number, { x, y }: Point): Point => ({
  x: WAYS[k].x ? -x : x,
  y: WAYS[k].y ? -y : y,
});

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

/** Puts each at its place at once, with no way between, as once you have changed over with one. */
export function placeDoubles({ player, arena }: World, stats: MechStats): void {
  for (const [k, double] of player.strange.doubles.entries()) {
    const place = placeOf(player, arena.floor, WAYS[k]);
    settleBody(place, stats.player.bodyRadius, arena);
    Object.assign(double, { ...place, prevX: place.x, prevY: place.y });
  }
}

/** Leaves them where they are for a step, as while you are down. */
export function holdDoubles({ strange }: Player): void {
  for (const double of strange.doubles) {
    double.prevX = double.x;
    double.prevY = double.y;
  }
}

/** Each of them, and the share of your damage it does. */
export const doublesOf = (
  { player }: World,
  stats: MechStats,
): { readonly double: Double; readonly does: number }[] => {
  const opposites = oppositesOf(stats);
  return player.strange.doubles.map((double, k) => ({
    double,
    does: opposites[k]?.damageShare ?? 1,
  }));
};

/**
 * Fires a volley of yours again from each of them, `hard` times its own damage
 * as yours was. `muzzlesOf` is where one shoots from and at what, and `after` is
 * told which of them, from 1 up, fired what is newest among your bullets.
 */
export function fireDoubles(
  world: World,
  stats: MechStats,
  shot: {
    readonly pattern: PatternDef;
    readonly volley: number;
    readonly damage: number;
    readonly hard: number;
  },
  muzzlesOf: (double: Double) => readonly Muzzle[],
  after: (who: number, from: number) => void = () => undefined,
): void {
  const { playerBullets, arena, rng, shells, field } = world;
  // As its bullets are, its shells are the arm's that fires with it.
  const maker = playerBullets.makerIds.at(playerBullets.maker) ?? null;
  for (const [k, { double, does }] of doublesOf(world, stats).entries()) {
    const from = playerBullets.count;
    const deck = { beams: field.beams, who: k + 1, mech: double };
    const sky = { shells, side: 'player', maker, deck } as const;
    for (const own of muzzlesOf(double)) {
      const muzzle = { ...own, hard: shot.hard * does };
      fireVolley(shot.pattern, shot.volley, shot.damage, muzzle, playerBullets, arena, rng, sky);
    }
    after(k + 1, from);
  }
}

/** Sweeps their blades with yours. An enemy that one of you has cut, the other does not cut again. Returns how many they hurt. */
export function sweepDoubles(world: World, stats: MechStats): number {
  const { player, enemies, arena, tuning, tally, enemyBullets } = world;
  const scale = hitScale(player, stats);
  let hits = 0;
  for (const { double, does } of doublesOf(world, stats)) {
    for (const slot of GEAR_SLOTS) {
      const arm = stats.guns[slot];
      const settings = arm?.sweep;
      const { sweep } = player.weapon.guns[slot];
      if (!settings || !isSweeping(sweep, settings)) continue;
      const { x, y, aim } = double;
      const reach = sweepReach(sweep, settings, arm);
      const arc = { x, y, reach, heading: aim, half: settings.half };
      hits += strikeArc(
        ...([enemies, arc, settings.damage * does * scale] as const),
        ...([sweep.struck, arena, tuning.enemies] as const),
        // It staggers as yours does, but the guard is for what you do yourself.
        (enemy) => landed(world, arm, enemy, stats, { guard: null }),
      );
      const turn = settings.turns ? (i: number): void => turnBack(world, i) : undefined;
      if (settings.cuts) tally.cuts += cutBullets(enemyBullets, arc, turn);
    }
  }
  return hits;
}
