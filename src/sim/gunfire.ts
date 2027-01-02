import type { PatternDef, Point } from '../data/schemas';
import { secondTarget, type Aimed } from './aiming';
import { bankShot } from './bank';
import type { MechStats } from './build';
import { setMaker } from './bullets';
import { echoPlaces } from './dashPlaces';
import { fireDoubles, type Double } from './doubles';
import { droneMount } from './drones';
import { addEcho } from './echoes';
import { flare } from './gear';
import { kickBack } from './kick';
import { armMount, armMuzzle, autoMuzzle, bothWays, type Bearing } from './mounts';
import { joinOrbit } from './orbits';
import { paintShots } from './paint';
import { fireVolley, startPattern, stepEmitter, type Muzzle } from './patterns';
import { fedMuzzle, launchFrom } from './rack';
import type { Sky } from './shells';
import { damageOf, fedShot, shotOf, traitsFor, wideOf } from './shots';
import type { ArmSlot, GunSettings } from './weapon';
import type { World } from './world';

/** One gun's shots in a step, and all that comes of them: see arms.ts, which runs every arm. */

/** Three of its volleys in a row, as a core that has cooled right down owes each arm once: no closer than they can be told apart. */
const tripled = (pattern: PatternDef, gapMs: number): PatternDef => ({
  ...pattern,
  volleys: pattern.volleys * 3,
  volleyIntervalMs: Math.max(pattern.volleyIntervalMs, gapMs),
});

/** What a gun is asked to do in this step. */
export interface Order {
  /** Whether a shot is due. */
  readonly shot: boolean;
  /** Whether the trigger is held. */
  readonly trigger: boolean;
  readonly aimAt: Point | null;
  /** What it goes for, if it or something else aims it: see aiming.ts. */
  readonly target: Aimed | null;
  /** How hard the mech hits now: see hitScale.ts. */
  readonly hard: number;
}

/** Where an arm's shots leave a mech, and which way: straight at what it points at by itself, or where you point. */
export function leaves(
  { tuning }: Pick<World, 'tuning'>,
  mech: Bearing,
  slot: ArmSlot,
  settings: GunSettings,
  { target, aimAt }: Pick<Order, 'target' | 'aimAt'>,
  mount: Point = armMount(mech, slot, tuning.arms),
): Muzzle {
  if (target?.points) return autoMuzzle(mech, slot, target, settings, tuning.arms, mount);
  return armMuzzle(mech, slot, settings.auto ? null : aimAt, settings, tuning.arms, mount);
}

/**
 * One gun's step: starts its pattern if a shot is due, and fires what is due.
 * Each volley leaves from its own barrel first, or a rack's cell, then behind
 * you with legs that fire both ways, then from the second drone of a pair, and
 * then from each mech of yours across the room, and last what a cross feed adds
 * to it, the same way round: in that order, since chance is drawn from as they
 * go. An echo is noted of the first alone. Returns how many volleys fired, not
 * counting those behind you, the doubles' and what was fed.
 */
export function fireGun(
  world: World,
  slot: ArmSlot,
  settings: GunSettings,
  order: Order,
  stats: MechStats,
): number {
  const { player, playerBullets, arena, rng, shells, field } = world;
  const { shot: due, aimAt, target } = order;
  const gun = player.weapon.guns[slot];
  const { triple } = player.frame;
  const mount = droneMount(world, slot, settings, 0);
  const held = leaves(world, player, slot, settings, order, mount);
  if (settings.paint) {
    const shot = shotOf(world, gun, settings, stats, null);
    return paintShots(world, slot, settings.paint, order, held, shot, stats);
  }
  if (due) {
    const plain = shotOf(world, gun, settings, stats, target);
    const wide = wideOf(gun, settings);
    const own = wide === 1 ? plain : { ...plain, bulletRadius: plain.bulletRadius * wide };
    gun.wide = false;
    const shot = triple[slot] ? tripled(own, stats.quirks.snap?.gapMs ?? 0) : own;
    triple[slot] = false;
    const whole = damageOf(world, settings, stats, shot.damage);
    // What goes into a bank is missing from the shot.
    const damage = whole * bankShot(world, slot, settings, stats, shot, whole * order.hard);
    startPattern(gun.emitter, shot, damage, order.hard);
    gun.volleys += 1;
    kickBack(world, held.facing, settings.kick ?? 0);
  }
  const { pattern, fired: first, damage, hard } = gun.emitter;
  if (!pattern) return 0;
  // A drone is on no mech, so a beam of its own stays where it was fired.
  const mech = settings.auto ? null : player;
  const deck = { beams: field.beams, who: 0, mech };
  const sky: Sky = { shells, side: 'player', maker: slot, deck };
  const traits = traitsFor(pattern, stats, target);
  const muzzle = { ...fedMuzzle(world, held, settings, gun.volleys), traits };
  const begins = playerBullets.count;
  setMaker(playerBullets, slot);
  const count = stepEmitter(gun.emitter, muzzle, playerBullets, arena, rng, sky);
  if (count === 0) {
    setMaker(playerBullets, null);
    return 0;
  }
  const own = playerBullets.count - begins;
  gun.shotAngle = held.facing;
  const circle = (who: number, from: number): void => {
    if (settings.orbit) joinOrbit(world, settings.orbit, who, from, aimAt, gun.volleys - 1);
  };
  circle(0, begins);
  const more = bothWays(muzzle, player, settings).slice(1);
  const pair = settings.auto && settings.auto.count > 1;
  // The second drone of a pair fires its own volley, at a target of its own.
  const other = pair ? secondTarget(world, slot, settings, target) : null;
  if (pair) {
    const there = droneMount(world, slot, settings, 1);
    const second = leaves(world, player, slot, settings, { target: other, aimAt }, there);
    more.push(...bothWays(second, player, settings));
  }
  // It has no drones of its own in the air, and no rack, so theirs all leave its arm.
  const from = (double: Double): readonly Muzzle[] =>
    (pair ? [target, other] : [target]).flatMap((each) => {
      const at = leaves(world, double, slot, settings, { target: each, aimAt });
      return bothWays({ ...at, traits }, double, settings);
    });
  for (let volley = first; volley < first + count; volley++) {
    const newest = playerBullets.count;
    for (const each of more) {
      const way = { ...each, hard, traits };
      fireVolley(pattern, volley, damage, way, playerBullets, arena, rng, sky);
    }
    circle(0, newest);
    fireDoubles(world, stats, { pattern, volley, damage, hard }, from, circle);
    if (settings.echoMs === undefined) continue;
    for (const place of echoPlaces(world, settings, { ...muzzle, hard })) {
      addEcho(world.echoes, { slot, pattern, volley, damage }, place, settings.echoMs);
    }
  }
  fireFed(world, slot, settings, stats, order, muzzle);
  setMaker(playerBullets, null);
  const { fed } = settings.now ?? {};
  if (fed !== undefined) launchFrom(world, fed, stats, begins, own, muzzle);
  return pair ? count * 2 : count;
}

/** Fires a cross feed's rounds beside a shot: out of the same barrel, or straight behind each mech from its drum. */
function fireFed(
  world: World,
  slot: ArmSlot,
  settings: GunSettings,
  stats: MechStats,
  order: Order,
  muzzle: Muzzle,
): void {
  const fed = fedShot(world, settings, stats);
  if (!fed) return;
  const { playerBullets, arena, rng, shells, player, tuning } = world;
  const { pattern, damage, traits, rear } = fed;
  const { hard } = order;
  const feeds = settings.now?.feeds;
  if (feeds) {
    // A round is seen to go from the one arm to the other, across your back.
    const { x, y } = armMount(player, feeds.slot, tuning.arms);
    const [dx, dy] = [muzzle.x - x, muzzle.y - y];
    flare(world, 'handOver', { x, y }, Math.hypot(dx, dy), Math.atan2(dy, dx));
  }
  const ways = (mech: Bearing, at: Muzzle): Muzzle[] => {
    const { x, y, aim } = mech;
    const straight = { x, y, facing: aim + Math.PI, reach: 0, target: null };
    return (rear ? [straight] : bothWays(at, mech, settings)).map((each) => ({ ...each, traits }));
  };
  const sky: Sky = { shells, side: 'player' };
  for (const each of ways(player, muzzle)) {
    fireVolley(pattern, 0, damage, { ...each, hard }, playerBullets, arena, rng, sky);
  }
  fireDoubles(world, stats, { pattern, volley: 0, damage, hard }, (double) =>
    ways(double, leaves(world, double, slot, settings, order)),
  );
}
