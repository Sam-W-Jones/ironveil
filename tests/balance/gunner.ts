import type { Point } from '../../src/data/schemas';
import type { MechStats } from '../../src/sim/build';
import { isShielded, isTarget, type Enemy } from '../../src/sim/enemies';
import { chargeShare, ARM_SLOTS } from '../../src/sim/weapon';
import { isMelee } from '../../src/sim/meleeStats';
import { heatShare, isOverheated } from '../../src/sim/heat';
import type { World } from '../../src/sim/world';
import { isPlated, isScreened, offFront } from './plates';
import { meleeRange } from './pilotMelee';
import { inSight } from './runWalk';
import { viewAt } from './seen';
import type { Skill } from './skills';

/** How the pilot shoots: whom, from how far, with what lead, and when to ease off. */

export interface Profile {
  /** The speed of its bullets, in pixels a second: for the lead. */
  readonly speed: number;
  /** The range it likes, from nearest to farthest. */
  readonly lo: number;
  readonly hi: number;
  /** Whether a shot needs a clear line: a shell, or a bullet that passes through cover, does not. */
  readonly needsLine: boolean;
  readonly charged: boolean;
  /** Whether it fights with melee arms alone: its range is then to the edge of an enemy, not its middle. */
  readonly melee?: boolean;
  /** For a mech with both, the reach of its melee arms, to the edge of an enemy: within it, they come first. */
  readonly strikes?: number;
}

/** What the mech fires, averaged over the arms that fire bullets. */
export function profileOf(world: World, stats: MechStats): Profile {
  let n = 0;
  const sum = { speed: 0, lo: 0, hi: 0 };
  let line = true;
  let charged = false;
  for (const slot of ARM_SLOTS) {
    const gun = stats.guns[slot];
    const pattern = gun?.patternId ? world.content.patterns.get(gun.patternId) : undefined;
    // Of what a blow sends out, or a drone of its own aims, it need take no account.
    if (!gun || !pattern || gun.auto || isMelee(gun)) continue;
    const wide = pattern.spreadDeg >= 20;
    const lo = pattern.lob ? 250 : wide ? 110 : 170;
    const hi = Math.max(
      lo + 40,
      Math.min(pattern.range ?? 360, pattern.lob ? 420 : wide ? 240 : 320) - 15,
    );
    sum.speed += pattern.lob ? 400 : pattern.speed;
    sum.lo += lo;
    sum.hi += hi;
    n += 1;
    if (pattern.lob || pattern.hollow) line = false;
    if (gun.charge) charged = true;
  }
  const close = meleeRange(stats);
  if (n === 0) {
    return close
      ? { speed: 2400, ...close, needsLine: true, charged: false, melee: true }
      : { speed: 600, lo: 150, hi: 260, needsLine: true, charged: false };
  }
  const guns = { speed: sum.speed / n, hi: sum.hi / n, needsLine: line, charged };
  // With both, it is well placed anywhere from an arm's length to as far as its guns like.
  return close ? { ...guns, lo: close.lo, strikes: close.hi } : { ...guns, lo: sum.lo / n };
}

/** The enemies on the screen from where the mech stands. */
export function onScreen(world: World): Enemy[] {
  const { player, enemies } = world;
  const v = viewAt(world, player.x, player.y);
  return enemies.filter(
    ({ x, y, def }) =>
      x > v.left - def.radius &&
      x < v.right + def.radius &&
      y > v.top - def.radius &&
      y < v.bottom + def.radius,
  );
}

/**
 * The enemy to shoot: the nearest it can reach from here, a boss or a warden
 * counting as nearer, and one shielded or behind a plate as farther.
 */
export function pickTarget(world: World, from: readonly Enemy[], keep: Enemy | null): Enemy | null {
  const { player, arena, enemies, tuning } = world;
  const far = (e: Enemy): number => {
    let d = Math.hypot(e.x - player.x, e.y - player.y);
    if (e.def.aura || e.def.rank === 'boss') d -= 150;
    if (isShielded(e)) d += 150;
    if (isPlated(e, player) || isScreened(e, player, enemies)) d += 200;
    if (!isTarget(e, tuning.enemies)) d += 1000;
    if (!inSight(arena, player, e, 16)) d += 120;
    // Sticking to one it has begun on saves it swinging between two.
    return e === keep ? d - 60 : d;
  };
  return from.reduce<Enemy | null>((a, b) => (a && far(a) <= far(b) ? a : b), null);
}

/** Where to aim at an enemy: ahead of it by how far its shots take to arrive, as far as the skill leads. */
export function leadPoint(world: World, e: Enemy, profile: Profile, skill: Skill): Point {
  const { player } = world;
  const [vx, vy] = [e.x - e.prevX, e.y - e.prevY];
  let t = 0;
  for (let i = 0; i < 2; i++)
    t = Math.hypot(e.x + vx * t - player.x, e.y + vy * t - player.y) / (profile.speed / 60);
  const lead = Math.min(t, 90) * skill.lead;
  return { x: e.x + vx * lead, y: e.y + vy * lead };
}

/** Where the gun's heat stands, for easing off. Returns the new state of `easing`. */
export function easing(world: World, stats: MechStats, was: boolean, skill: Skill): boolean {
  const share = heatShare(world.player.weapon.heat, stats.heat);
  if (isOverheated(world.player.weapon.heat)) return false;
  if (share >= skill.heatEase) return true;
  return was && share > skill.heatResume;
}

/** How full the most charged gun is, from 0 to 1, or -1 when none charges. */
export function mostCharged(world: World, stats: MechStats): number {
  let most = -1;
  for (const slot of ARM_SLOTS) {
    const gun = stats.guns[slot];
    if (gun?.charge && !isMelee(gun))
      most = Math.max(most, chargeShare(world.player.weapon.guns[slot], gun));
  }
  return most;
}

export { offFront };
