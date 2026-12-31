import type { Tuning } from '../config/tuning';
import type { PatternDef, Point } from '../data/schemas';
import { isDown } from './armour';
import type { MechStats } from './build';
import { fireDoubles } from './doubles';
import { hitScale } from './drift';
import { addEcho } from './echoes';
import { patternOf } from './everyNth';
import type { Enemy } from './enemies';
import { startBlow } from './hands';
import { kickBack } from './kick';
import { dashNow } from './onDash';
import { joinOrbit } from './orbits';
import { singleShot, startPattern, stepEmitter, type Muzzle } from './patterns';
import type { Player } from './player';
import type { Sky } from './shells';
import { nearestInSight } from './sight';
import { throwSink } from './sinks';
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

/** What of a mech says where its arms are: a double of yours has it too. */
type Bearing = Pick<Player, 'x' | 'y' | 'aim'>;

/** How far from the mech's centre the arms are, in each of the slots one may be in. */
export type ArmPlaces = Pick<Tuning['arms'], 'spread' | 'headAhead' | 'backBehind'>;

/**
 * Where an arm's barrel starts: `spread` to the side of the mech's centre,
 * square to its aim, or on its centre line for one in place of the head or on
 * the back. With y pointing down, the left arm is the one on the left when
 * looking along the aim.
 */
export function armMount(player: Bearing, slot: ArmSlot, places: ArmPlaces): Point {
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
  player: Bearing,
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
function shotOf({ content }: World, gun: Gun, settings: GunSettings, homing: number): PatternDef {
  const id = patternOf(gun, settings);
  const pattern = content.patterns.get(id ?? '');
  // parseContent refuses a gun whose pattern does not exist.
  if (!pattern) throw new Error(`no "${id}" pattern`);
  const shot = settings.single ? singleShot(pattern) : pattern;
  return homing > 0 && !shot.lob ? { ...shot, homing: shot.homing + homing } : shot;
}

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
  const scale = hitScale(player, stats);
  const shots = pullTriggers(weapon, trigger, stats.guns, stats.heat, found, dash);
  let fired = 0;
  for (const slot of ARM_SLOTS) {
    const settings = stats.guns[slot];
    const gun = weapon.guns[slot];
    // An arm emptied part way through a pattern stops firing it, as does one
    // whose gun has been changed for a blade or a shield.
    if (settings?.patternId === undefined) gun.emitter.pattern = null;
    if (!settings) continue;
    let count = 0;
    if (settings.sweep || settings.sink || settings.hand) {
      if (shots[slot] === 0) continue;
      if (settings.sweep) startSweep(gun.sweep, player.aim);
      if (settings.hand) startBlow(player.strange.hands[slot]);
      if (settings.sink) {
        throwSink(
          world,
          armMuzzle(player, slot, aimAt, settings, world.tuning.arms),
          settings.sink,
          scale,
        );
      } else world.tally.sweeps += 1;
      gun.shotAngle = player.aim;
      kickBack(world, player.aim, settings.kick ?? 0);
      count = 1;
    } else if (settings.patternId !== undefined) {
      const muzzle = settings.auto
        ? autoMuzzle(player, slot, targets[slot], settings, world.tuning.arms)
        : armMuzzle(player, slot, aimAt, settings, world.tuning.arms);
      if (shots[slot] > 0) {
        const shot = shotOf(world, gun, settings, stats.homing);
        startPattern(gun.emitter, shot, shotDamage(settings, shot.damage, shots[slot]) * scale);
        kickBack(world, muzzle.facing, (settings.kick ?? 0) * shots[slot]);
      }
      const { playerBullets, arena, rng, shells } = world;
      const sky: Sky = { shells, side: 'player' };
      const { pattern, fired: first, damage } = gun.emitter;
      const newest = playerBullets.count;
      count = stepEmitter(gun.emitter, muzzle, playerBullets, arena, rng, sky);
      const { orbit } = settings;
      if (orbit) joinOrbit(world, orbit, 0, newest, aimAt);
      for (let volley = first; pattern && volley < first + count; volley++) {
        fireDoubles(
          world,
          stats,
          slot,
          { pattern, volley, damage },
          settings,
          aimAt,
          (who, from) => {
            if (orbit) joinOrbit(world, orbit, who, from, aimAt);
          },
        );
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
