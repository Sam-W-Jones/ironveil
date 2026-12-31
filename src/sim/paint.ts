import type { PatternDef, Point } from '../data/schemas';
import { isDown } from './armour';
import type { MechStats } from './build';
import { isTarget, type Enemy } from './enemy';
import { fireDoubles } from './doubles';
import { addShotHeat, isOverheated } from './heat';
import type { Order } from './gunfire';
import { armMount, bothWays } from './mounts';
import { hurtId } from './pair';
import { fireVolley, type Muzzle } from './patterns';
import { isClear } from './sight';
import { stepsIn } from './time';
import type { ArmSlot } from './weapon';
import type { World } from './world';

/**
 * A gun that paints (Phase 12: an arm's `paint`): while the trigger is held
 * it marks the enemy under your aim, one each `markMs`, up to `max`; when you
 * let go, a shot of its pattern flies at every mark. A mark is kept by its
 * enemy's hurtId, so a pair is one mark. An overheat or a fall drops them all.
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

/**
 * One step of a painting arm. Returns how many shots it fired, which is none
 * until the trigger is let go with something marked.
 */
export function paintShots(
  world: World,
  slot: ArmSlot,
  paint: PaintSettings,
  { trigger: held, aimAt, hard }: Pick<Order, 'trigger' | 'aimAt' | 'hard'>,
  mount: Point,
  shot: PatternDef,
  stats: MechStats,
): number {
  const { player, enemies, playerBullets, arena, rng } = world;
  const gun = player.weapon.guns[slot];
  const settings = stats.guns[slot];
  if (!settings) return 0;
  if (isDown(player.armour) || isOverheated(player.weapon.heat)) {
    gun.marks.length = 0;
    gun.markWait = 0;
    return 0;
  }
  gun.marks = gun.marks.filter((id) => markedOn(enemies, id) !== undefined);
  if (held) {
    if (gun.markWait > 0) gun.markWait -= 1;
    else if (aimAt && gun.marks.length < paint.max) {
      const enemy = nextMark(world, mount, aimAt, gun.marks, paint.reach);
      if (enemy) {
        gun.marks.push(hurtId(enemy));
        gun.markWait = stepsIn(paint.markMs);
        world.tally.marks += 1;
      }
    }
    return 0;
  }
  gun.markWait = 0;
  let fired = 0;
  for (const id of gun.marks) {
    const enemy = markedOn(enemies, id);
    if (!enemy) continue;
    const at = ({ x, y }: Point): Muzzle => {
      const facing = Math.atan2(enemy.y - y, enemy.x - x);
      return { x, y, facing, reach: settings.barrelLength, target: enemy, hard };
    };
    const from = playerBullets.count;
    const { damage } = shot;
    for (const muzzle of bothWays(at(mount), player, settings)) {
      fireVolley(shot, 0, damage, muzzle, playerBullets, arena, rng, null);
    }
    fireDoubles(world, stats, { pattern: shot, volley: 0, damage, hard }, (double) =>
      bothWays(at(armMount(double, slot, world.tuning.arms)), double, settings),
    );
    // Each missile keeps to the enemy it was fired at, whatever comes nearer.
    for (let i = from; i < playerBullets.count; i++) playerBullets.lock[i] = id + 1;
    fired += 1;
  }
  gun.marks.length = 0;
  if (fired === 0) return 0;
  addShotHeat(player.weapon.heat, settings.heatPerShot * fired, stats.heat);
  gun.shotAngle = player.aim;
  return fired;
}
