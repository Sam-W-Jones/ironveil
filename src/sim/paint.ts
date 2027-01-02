import type { PatternDef, Point } from '../data/schemas';
import { isDown } from './armour';
import type { MechStats } from './build';
import { isTarget, type Enemy } from './enemy';
import { fireDoubles } from './doubles';
import { setMaker } from './bullets';
import { addShotHeat, isOverheated } from './heat';
import type { Order } from './gunfire';
import { armMount, bothWays } from './mounts';
import { hurtId } from './pair';
import { fireVolley, type Muzzle } from './patterns';
import { fedMuzzle, launchFrom } from './rack';
import { isClear } from './sight';
import { stepsIn } from './time';
import type { ArmSlot, Gun } from './weapon';
import type { World } from './world';

/**
 * A gun that paints (Phase 12: an arm's `paint`): while the trigger is held
 * it marks the enemy under your aim, one each `markMs`, and keeps the last `max`
 * of them. Each time it fires, a shot of its pattern flies at every mark, or
 * with none where you aim. A mark is kept by its enemy's hurtId, so a pair is one
 * mark. Letting go, an overheat or a fall drops them all.
 */
export interface PaintSettings {
  readonly max: number;
  readonly markMs: number;
  /** How far from the aim point an enemy's edge may be and still be marked. */
  readonly reach: number;
}

/** The living enemy a mark is on, or undefined once it is gone. */
const markedOn = (enemies: readonly Enemy[], id: number): Enemy | undefined =>
  enemies.find((enemy) => hurtId(enemy) === id);

/** The enemies the gun in a slot has marked now, oldest first. */
export function paintedBy(world: World, slot: ArmSlot): Enemy[] {
  return world.player.weapon.guns[slot].marks.flatMap((id) => markedOn(world.enemies, id) ?? []);
}

/** The enemy to mark next: the one whose edge is nearest the aim point, in reach, in sight, not yet marked. */
function nextMark(
  world: World,
  from: Point,
  aimAt: Point,
  marks: number[],
  reach: number,
): Enemy | null {
  let best: Enemy | null = null;
  let gap = Infinity;
  for (const enemy of world.enemies) {
    if (!isTarget(enemy, world.tuning.enemies) || marks.includes(hurtId(enemy))) continue;
    const off = Math.hypot(enemy.x - aimAt.x, enemy.y - aimAt.y) - enemy.def.radius;
    if (off > reach || off >= gap || !isClear(from, enemy, 0, world.arena)) continue;
    best = enemy;
    gap = off;
  }
  return best;
}

/** Marks what your aim passes, in a step the trigger is held. */
function mark(world: World, gun: Gun, paint: PaintSettings, from: Point, aimAt: Point): void {
  if (gun.markWait > 0) {
    gun.markWait -= 1;
    return;
  }
  const enemy = nextMark(world, from, aimAt, gun.marks, paint.reach);
  if (!enemy) return;
  // The newest mark takes the place of the oldest.
  if (gun.marks.length >= paint.max) gun.marks.shift();
  gun.marks.push(hurtId(enemy));
  gun.markWait = stepsIn(paint.markMs);
  world.tally.marks += 1;
}

/** One step of a painting arm. Returns how many shots it fired: one for each mark when a volley is due. */
export function paintShots(
  world: World,
  slot: ArmSlot,
  paint: PaintSettings,
  { shot: due, trigger, aimAt, hard }: Pick<Order, 'shot' | 'trigger' | 'aimAt' | 'hard'>,
  mount: Muzzle,
  shot: PatternDef,
  stats: MechStats,
): number {
  const { player, enemies, playerBullets, arena, rng } = world;
  const gun = player.weapon.guns[slot];
  const settings = stats.guns[slot];
  // Nothing leaves it while something keeps it at rest, and it keeps its marks.
  if (!settings || settings.now?.rests) return 0;
  const shut = isDown(player.armour) || isOverheated(player.weapon.heat);
  if (!due && (shut || !(trigger || settings.now?.fires))) {
    gun.marks.length = 0;
    gun.markWait = 0;
    return 0;
  }
  gun.marks = gun.marks.filter((id) => markedOn(enemies, id) !== undefined);
  if (aimAt) mark(world, gun, paint, mount, aimAt);
  if (!due) return 0;
  const begins = playerBullets.count;
  const { damage } = shot;
  let last = mount;
  setMaker(playerBullets, slot);
  const targets = gun.marks.flatMap((id) => markedOn(enemies, id) ?? []);
  for (const enemy of targets.length > 0 ? targets : [null]) {
    // Each missile keeps to the enemy it was fired at, whatever comes nearer.
    const at = (muzzle: Muzzle): Muzzle => {
      if (!enemy) return { ...muzzle, hard };
      const facing = Math.atan2(enemy.y - muzzle.y, enemy.x - muzzle.x);
      return { ...muzzle, facing, target: enemy, hard, traits: { seeks: hurtId(enemy) } };
    };
    gun.volleys += 1;
    last = fedMuzzle(world, at(mount), settings, gun.volleys);
    for (const muzzle of bothWays(last, player, settings)) {
      fireVolley(shot, 0, damage, muzzle, playerBullets, arena, rng, null);
    }
    fireDoubles(world, stats, { pattern: shot, volley: 0, damage, hard }, (double) => {
      const from = { ...armMount(double, slot, world.tuning.arms), reach: settings.barrelLength };
      return bothWays(at({ ...from, facing: double.aim, target: aimAt }), double, settings);
    });
  }
  setMaker(playerBullets, null);
  const fired = Math.max(1, targets.length);
  const { fed } = settings.now ?? {};
  if (fed !== undefined) launchFrom(world, fed, stats, begins, fired, last);
  // The trigger has paid for the first.
  addShotHeat(player.weapon.heat, settings.heatPerShot * (fired - 1), stats.heat);
  gun.shotAngle = player.aim;
  return fired;
}
