import type { PatternDef } from '../data/schemas';
import type { Aimed } from './aiming';
import type { MechStats } from './build';
import type { BulletTraits } from './bullets';
import { patternOf } from './everyNth';
import { singleShot, type Muzzle } from './patterns';
import { hotPattern, hotStep } from './pyrometer';
import type { Gun, GunSettings } from './weapon';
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
  return changed(world, settings.single ? singleShot(pattern) : pattern, settings, stats, target);
}

/** How many times as wide as its pattern says an arm's next shot is, as one a dash has made ready. */
export const wideOf = ({ wide }: Pick<Gun, 'wide'>, { dashWide = 1 }: GunSettings): number =>
  wide ? dashWide : 1;

/** A pattern with how far your head has it turn, how far a shell is called, and what the heat does to it. */
function changed(
  world: World,
  shot: PatternDef,
  settings: GunSettings,
  stats: MechStats,
  target: Aimed | null,
): PatternDef {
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
  if (shot.lob || shot.ray) return shot.homing;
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
): number {
  const damage = settings.now?.damage ?? plain;
  const hot = hotStep(world, stats);
  return hot && serves(headAs(stats, 'pyrometer') ?? {}, settings) ? damage * hot.damage : damage;
}

/** What a cross feed fires beside a shot. */
export interface FedShot {
  readonly pattern: PatternDef;
  readonly damage: number;
  readonly traits: Muzzle['traits'];
  /** Whether it goes straight behind the mech, from the drum on its back, and not out of the barrel. */
  readonly rear: boolean;
}

/** A round of the other gun's, or all of its shot, or with no other a round of the gun's own. */
export function fedShot(world: World, settings: GunSettings, stats: MechStats): FedShot | null {
  const { feeds, rear = false } = settings.now ?? {};
  const from = feeds ? stats.guns[feeds.slot] : rear ? settings : null;
  const pattern = world.content.patterns.get(from?.patternId ?? '');
  if (!from || !pattern) return null;
  const shot = changed(world, feeds?.whole ? pattern : singleShot(pattern), from, stats, null);
  const damage = damageOf(world, from, stats, shot.damage);
  return { pattern: shot, damage, traits: traitsFor(shot, stats, null), rear };
}
