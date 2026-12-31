import type { Tuning } from '../config/tuning';
import type { PatternDef, Point } from '../data/schemas';
import { isDown } from './armour';
import type { MechStats } from './build';
import { addEcho } from './echoes';
import { patternOf } from './everyNth';
import type { Enemy } from './enemies';
import { fireRateScale, hitScale, landingHarder } from './frameRates';
import { kickBack } from './kick';
import { dashNow } from './onDash';
import { singleShot, startPattern, stepEmitter, type Muzzle } from './patterns';
import type { Player } from './player';
import type { Sky } from './shells';
import { nearestInSight } from './sight';
import { perSlot } from './slots';
import { startSweep } from './sweep';
import {
  ARM_SLOTS,
  pullTriggers,
  shotDamage,
  type ArmSlot,
  type Gun,
  type GunSettings,
} from './weapon';
import type { World } from './world';

/**
 * The arms (plan, Phase 2): all fire from the left button, each from its own
 * place on the mech, through the one pattern runner. Each arm's shots head for
 * the aim point, so the streams meet where you point.
 */

/** How far from the mech's centre the arms are, in each of the slots one may be in. */
export type ArmPlaces = Pick<Tuning['arms'], 'spread' | 'headAhead' | 'backBehind'>;

/**
 * Where an arm's barrel starts: `spread` to the side of the mech's centre,
 * square to its aim, or on its centre line for one in place of the head or on
 * the back. With y pointing down, the left arm is the one on the left when
 * looking along the aim.
 */
export function armMount(player: Player, slot: ArmSlot, places: ArmPlaces): Point {
  const side = slot === 'leftArm' ? -places.spread : slot === 'rightArm' ? places.spread : 0;
  const ahead = slot === 'head' ? places.headAhead : slot === 'back' ? -places.backBehind : 0;
  const cos = Math.cos(player.aim);
  const sin = Math.sin(player.aim);
  return { x: player.x - side * sin + ahead * cos, y: player.y + side * cos + ahead * sin };
}

/**
 * Where an arm's shots come from and which way they go. They head from the
 * arm's mount to the aim point. With no aim point, or one closer to the
 * mech's centre than `convergeMin`, they go straight along the aim.
 */
export function armMuzzle(
  player: Player,
  slot: ArmSlot,
  aimAt: Point | null,
  gun: GunSettings,
  arms: Tuning['arms'],
): Muzzle {
  const mount = armMount(player, slot, arms);
  const far =
    aimAt !== null && Math.hypot(aimAt.x - player.x, aimAt.y - player.y) >= arms.convergeMin;
  const facing = far ? Math.atan2(aimAt.y - mount.y, aimAt.x - mount.x) : player.aim;
  return { x: mount.x, y: mount.y, facing, reach: gun.barrelLength, target: aimAt };
}

/** Where an arm that aims itself shoots from, straight at what it has found. With nothing, as any other arm. */
function autoMuzzle(
  player: Player,
  slot: ArmSlot,
  target: Point | null,
  gun: GunSettings,
  arms: Tuning['arms'],
): Muzzle {
  const muzzle = armMuzzle(player, slot, target, gun, arms);
  if (!target) return muzzle;
  return { ...muzzle, facing: Math.atan2(target.y - muzzle.y, target.x - muzzle.x) };
}

/** The pattern an arm's next shot fires: cut down for an offline arm, and homing by as much as the tracker adds. */
function shotOf(
  { content }: World,
  gun: Gun,
  settings: GunSettings,
  homing: number,
  gapMs: number | null = null,
): PatternDef {
  const id = patternOf(gun, settings);
  const pattern = content.patterns.get(id ?? '');
  // parseContent refuses a gun whose pattern does not exist.
  if (!pattern) throw new Error(`no "${id}" pattern`);
  const single = settings.single ? singleShot(pattern) : pattern;
  const shot = gapMs === null ? single : tripled(single, gapMs);
  return homing > 0 && !shot.lob ? { ...shot, homing: shot.homing + homing } : shot;
}

/** Three of its volleys in a row, as a snap of the heat gives each arm once: no closer than they can be told apart. */
const tripled = (pattern: PatternDef, gapMs: number): PatternDef => ({
  ...pattern,
  volleys: pattern.volleys * 3,
  volleyIntervalMs: Math.max(pattern.volleyIntervalMs, gapMs),
});

/** The same volley, faced the other way and aimed at the other side of the mech. */
const behindOf = (muzzle: Muzzle, { x, y }: Player): Muzzle => ({
  ...muzzle,
  facing: muzzle.facing + Math.PI,
  target: muzzle.target && { x: 2 * x - muzzle.target.x, y: 2 * y - muzzle.target.y },
});

/** What an arm that aims itself shoots at: the nearest enemy in its range with a clear line. Null for any other arm. */
function targetOf(world: World, slot: ArmSlot, gun: GunSettings | null): Enemy | null {
  if (!gun?.auto || isDown(world.player.armour)) return null;
  const { player, enemies, arena, content, tuning } = world;
  const from = armMount(player, slot, tuning.arms);
  const width = content.patterns.get(gun.patternId ?? '')?.bulletRadius ?? 0;
  return nearestInSight(enemies, from, gun.auto.range, width, arena, tuning.enemies);
}

/**
 * Runs every arm for one step: fires a shot from each arm whose trigger
 * allows it, a charged one with its charge's damage, and every volley due
 * from any arm's pattern, from the tip of that arm's barrel. A blade
 * begins its sweep instead. An arm with an echo notes each volley to be fired
 * again. Returns how many volleys and sweeps there were.
 */
export function fireArms(
  world: World,
  trigger: boolean,
  aimAt: Point | null,
  stats: MechStats,
  perArm?: Record<ArmSlot, number>,
): number {
  const { player } = world;
  const { weapon } = player;
  const targets = perSlot((slot) => targetOf(world, slot, stats.guns[slot]));
  const found = perSlot((slot) => targets[slot] !== null);
  const dash = dashNow(player.dash, stats.dash);
  const scale = fireRateScale(world, stats);
  const hard = hitScale(world, stats);
  const shots = pullTriggers(weapon, trigger, stats.guns, stats.heat, found, dash, scale);
  let fired = 0;
  for (const slot of ARM_SLOTS) {
    const settings = stats.guns[slot];
    const gun = weapon.guns[slot];
    // An arm emptied part way through a pattern stops firing it, as does one
    // whose gun has been changed for a blade or a shield.
    if (settings?.patternId === undefined) gun.emitter.pattern = null;
    if (!settings) continue;
    let count = 0;
    if (settings.sweep) {
      if (shots[slot] === 0) continue;
      startSweep(gun.sweep, player.aim);
      gun.shotAngle = player.aim;
      kickBack(world, player.aim, settings.kick ?? 0);
      world.tally.sweeps += 1;
      count = 1;
    } else if (settings.patternId !== undefined) {
      const muzzle = settings.auto
        ? autoMuzzle(player, slot, targets[slot], settings, world.tuning.arms)
        : armMuzzle(player, slot, aimAt, settings, world.tuning.arms);
      if (shots[slot] > 0) {
        const { triple } = player.frame;
        const gap = triple[slot] ? (stats.quirks.snap?.gapMs ?? 0) : null;
        const shot = landingHarder(shotOf(world, gun, settings, stats.homing, gap), hard);
        triple[slot] = false;
        const damage = shotDamage(settings, shot.damage, shots[slot]) * hard;
        startPattern(gun.emitter, shot, damage);
        if (settings.behind) startPattern(gun.behind, shot, damage);
        kickBack(world, muzzle.facing, (settings.kick ?? 0) * shots[slot]);
      }
      const { playerBullets, arena, rng, shells } = world;
      const sky: Sky = { shells, side: 'player' };
      const { pattern, fired: first, damage } = gun.emitter;
      count = stepEmitter(gun.emitter, muzzle, playerBullets, arena, rng, sky);
      if (settings.behind) {
        stepEmitter(gun.behind, behindOf(muzzle, player), playerBullets, arena, rng, sky);
      }
      if (count > 0) gun.shotAngle = muzzle.facing;
      if (pattern && settings.echoMs !== undefined) {
        for (let volley = first; volley < first + count; volley++) {
          addEcho(world.echoes, { slot, pattern, volley, damage }, muzzle, settings.echoMs);
        }
      }
    }
    if (count === 0) continue;
    gun.sinceShot = 0;
    fired += count;
    if (perArm) perArm[slot] += count;
  }
  return fired;
}
