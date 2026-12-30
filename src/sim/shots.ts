import type { PatternDef } from '../data/schemas';
import type { Aimed } from './aiming';
import { armMount } from './arms';
import type { MechStats } from './build';
import type { BulletTraits } from './bullets';
import { setMaker } from './bullets';
import { patternOf } from './everyNth';
import { flare } from './gear';
import { fireVolley, singleShot, type Muzzle } from './patterns';
import { hotPattern, hotStep } from './pyrometer';
import { rackMuzzle } from './rack';
import type { GearSlot } from './slots';
import { shotDamage, type Gun, type GunSettings } from './weapon';
import { headAs, serves } from './worn';
import type { World } from './world';

/** What a shot of an arm is once the head, the back part and a coupling have had their say. */

/** Farther than any room is wide, for a shell that lands wherever it is called to. */
const ANYWHERE = 4000;

/** The pattern an arm's next shot fires: cut down for an offline arm, and changed by whatever changes it. */
export function shotOf(
  world: World,
  gun: Gun,
  settings: GunSettings,
  stats: MechStats,
  target: Aimed | null,
): PatternDef {
  const id = patternOf(gun, settings);
  const pattern = world.content.patterns.get(id ?? '');
  // parseContent refuses a gun whose pattern does not exist.
  if (!pattern) throw new Error(`no "${id}" pattern`);
  const shot = settings.single ? singleShot(pattern) : pattern;
  const homing = homingOf(shot, settings, stats, target);
  const steered = homing === shot.homing ? shot : { ...shot, homing };
  const called = shot.lob && target?.points ? { ...steered, range: ANYWHERE } : steered;
  const hot = hotStep(world, stats);
  return hot && serves(headAs(stats, 'pyrometer') ?? {}, settings)
    ? hotPattern(called, hot)
    : called;
}

function homingOf(
  shot: PatternDef,
  settings: GunSettings,
  stats: MechStats,
  target: Aimed | null,
): number {
  if (shot.lob) return shot.homing;
  const director = headAs(stats, 'director');
  const sent = director && target && !target.points && serves(director, settings);
  return Math.max(shot.homing + stats.homing, sent ? director.homing : 0);
}

/** What the bullets of a shot do besides what their pattern says. */
export function traitsFor(
  shot: PatternDef,
  stats: MechStats,
  target: Aimed | null,
): Partial<BulletTraits> | undefined {
  // Only what a fire director sends: a drone's round follows whatever is nearest, as it did.
  const sent = target?.points === false && target.id !== undefined ? { seeks: target.id } : null;
  // One that bursts where it ends has not missed, and one that comes back does so already.
  const round = headAs(stats, 'tracker')?.returns && !shot.burst && !shot.returns;
  if (!sent && !round) return undefined;
  return { ...sent, ...(round && { returns: 'missed' as const }) };
}

/** The damage of a shot's bullets, with what the heat adds. */
export function damageOf(
  world: World,
  settings: GunSettings,
  stats: MechStats,
  plain: number,
  share: number,
): number {
  const damage = shotDamage(settings, plain, share);
  const hot = hotStep(world, stats);
  return hot && serves(headAs(stats, 'pyrometer') ?? {}, settings) ? damage * hot.damage : damage;
}

/** Of a missile arm's volleys, a rack throws two in three. The first of each three is the arm's own. */
export function fedMuzzle(
  world: World,
  muzzle: Muzzle,
  { now }: GunSettings,
  shots: number,
): Muzzle {
  if (now?.fed === undefined || shots % 3 === 0) return muzzle;
  return { ...muzzle, ...rackMuzzle(world, now.fed, muzzle.target) };
}

/** Shows a round going from one arm to the other, across your back. */
function handOver(world: World, from: GearSlot, to: Muzzle): void {
  const { x, y } = armMount(world.player, from, world.tuning.arms);
  const [dx, dy] = [to.x - x, to.y - y];
  flare(world, 'handOver', { x, y }, Math.hypot(dx, dy), Math.atan2(dy, dx));
}

/** A cross feed's rounds beside a shot: one of the other gun's, or all of its shot, or one behind you. */
export function fireFed(
  world: World,
  slot: GearSlot,
  settings: GunSettings,
  stats: MechStats,
  muzzle: Muzzle,
): void {
  const { feeds, behind } = settings.now ?? {};
  const { playerBullets, arena, rng, shells, content, player } = world;
  const other = feeds ? stats.guns[feeds.slot] : null;
  const from = other ?? (behind ? settings : null);
  const pattern = content.patterns.get(from?.patternId ?? '');
  if (!from || !pattern) return;
  const shot = feeds?.whole ? pattern : singleShot(pattern);
  if (feeds) handOver(world, feeds.slot, muzzle);
  setMaker(playerBullets, slot);
  const sky = { shells, side: 'player' as const };
  // One behind you leaves from the drum on your back, straight away from where you point.
  const { x, y, aim } = player;
  const place = other ? muzzle : { x, y, facing: aim + Math.PI, reach: 0, target: null };
  fireVolley(shot, 0, shotDamage(from, shot.damage, 1), place, playerBullets, arena, rng, sky);
  setMaker(playerBullets, null);
}
