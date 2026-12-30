import type { Tuning } from '../config/tuning';
import type { Point } from '../data/schemas';
import { aimTargets } from './aiming';
import { bankShot, loosenBanks } from './bank';
import type { MechStats } from './build';
import { setMaker } from './bullets';
import { echoPlaces } from './dashPlaces';
import { chargeEdge, loosenEdge } from './edge';
import { addEcho } from './echoes';
import { flare } from './gear';
import { kickBack } from './kick';
import { dashNow } from './onDash';
import { startPattern, stepEmitter, type Muzzle } from './patterns';
import type { Player } from './player';
import { sendDecoys, spendRounds } from './rack';
import type { Sky } from './shells';
import { damageOf, fedMuzzle, fireFed, shotOf, traitsFor } from './shots';
import { perSlot } from './slots';
import { startSweep } from './sweep';
import { ARM_SLOTS, pullTriggers, type ArmSlot, type GunSettings } from './weapon';
import { backAs } from './worn';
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

/** Where an arm shoots from, straight at what it goes for. */
function muzzleAt(
  player: Player,
  slot: ArmSlot,
  target: Point,
  gun: GunSettings,
  arms: Tuning['arms'],
): Muzzle {
  const muzzle = armMuzzle(player, slot, target, gun, arms);
  return { ...muzzle, facing: Math.atan2(target.y - muzzle.y, target.x - muzzle.x) };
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
  const targets = aimTargets(world, stats);
  const found = perSlot((slot) => targets[slot] !== null);
  const dash = dashNow(player.dash, stats.dash);
  const shots = pullTriggers(weapon, trigger, stats.guns, stats.heat, found, dash);
  chargeEdge(stats, shots);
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
      const at = targets[slot];
      const angle = at ? Math.atan2(at.y - player.y, at.x - player.x) : player.aim;
      startSweep(gun.sweep, angle);
      gun.shotAngle = angle;
      kickBack(world, angle, settings.kick ?? 0);
      if (settings.edge) loosenEdge(world, slot, stats, shots[slot]);
      world.tally.sweeps += 1;
      count = 1;
    } else if (settings.patternId !== undefined) {
      const target = targets[slot];
      const { arms } = world.tuning;
      const held = target?.points
        ? muzzleAt(player, slot, target, settings, arms)
        : armMuzzle(player, slot, settings.auto ? null : aimAt, settings, arms);
      if (settings.now?.banks !== undefined) {
        // They go into the bank in place of the room, and come out as one beam.
        if (shots[slot] > 0) bankShot(world, slot, settings, stats);
        continue;
      }
      if (shots[slot] > 0) {
        const shot = shotOf(world, gun, settings, stats, target);
        const damage = damageOf(world, settings, stats, shot.damage, shots[slot]);
        startPattern(gun.emitter, shot, damage);
        gun.volleys += 1;
        kickBack(world, held.facing, (settings.kick ?? 0) * shots[slot]);
      }
      const { playerBullets, arena, rng, shells } = world;
      const sky: Sky = { shells, side: 'player' };
      const { pattern, fired: first, damage } = gun.emitter;
      const traits = pattern ? traitsFor(pattern, stats, target) : undefined;
      const muzzle = fedMuzzle(world, { ...held, traits }, settings, gun.volleys);
      const begins = playerBullets.count;
      setMaker(playerBullets, slot);
      count = stepEmitter(gun.emitter, muzzle, playerBullets, arena, rng, sky);
      setMaker(playerBullets, null);
      if (count > 0) gun.shotAngle = held.facing;
      if (count > 0 && settings.now) afterShot(world, slot, settings, stats, muzzle, begins);
      if (pattern && settings.echoMs !== undefined) {
        for (let volley = first; volley < first + count; volley++) {
          for (const place of echoPlaces(world, settings, muzzle)) {
            addEcho(world.echoes, { slot, pattern, volley, damage }, place, settings.echoMs);
          }
        }
      }
    }
    if (count === 0) continue;
    gun.sinceShot = 0;
    fired += count;
    if (perArm) perArm[slot] += count;
  }
  loosenBanks(world, stats, targets);
  return fired;
}

/** What a head or a back part does with a shot once it is out. */
function afterShot(
  world: World,
  slot: ArmSlot,
  settings: GunSettings,
  stats: MechStats,
  muzzle: Muzzle,
  begins: number,
): void {
  const { fed } = settings.now ?? {};
  fireFed(world, slot, settings, stats, muzzle);
  if (fed === undefined) return;
  const { playerBullets, player } = world;
  const rack = backAs(stats, fed, 'rack');
  const { gear } = player.backs[fed];
  if (rack) sendDecoys(playerBullets, begins, rack, gear.launched);
  spendRounds(world, fed, stats, playerBullets.count - begins);
  gear.launched += 1;
  flare(world, 'launch', muzzle, 1, muzzle.facing);
}
