import type { BallDef } from '../data/meleeSchemas';
import type { Point } from '../data/schemas';
import { noCrates } from './arena';
import { FULL_TURN, meets, type Ball, type Weight } from './ballWeights';
import { noteBlow } from './blows';
import type { MechStats } from './build';
import { lunge, withSpeed } from './carry';
import { drawBurst } from './collapse';
import { settleCrates, smashNear, smashUnder } from './crates';
import { isTarget } from './enemy';
import { hitScale } from './hitScale';
import { guardOnce, meleeHit } from './meleeHit';
import { hurtId } from './pair';
import { clearRun, isClear } from './sight';
import type { GearSlot } from './slots';
import { STEPS_PER_SECOND } from './time';
import type { GunSettings } from './weapon';
import type { World } from './world';

/** A weight's flight out to where you point, and back into its swing. */

/** It flies to where you point, no nearer than it swings and no farther than its chain. */
export function throwOut(world: World, slot: GearSlot, def: BallDef, aimAt: Point | null): void {
  const { player, tally } = world;
  const { x, y, aim } = player;
  const gun = player.weapon.guns[slot];
  const { ball } = gun;
  const wanted = aimAt ? Math.hypot(aimAt.x - x, aimAt.y - y) : def.throwRange;
  const angle = aimAt ? Math.atan2(aimAt.y - y, aimAt.x - x) : aim;
  const far = Math.min(def.throwRange, Math.max(def.far, wanted));
  const harder = withSpeed(def.carries?.harder, ball.carried);
  ball.thrown = { x: x + Math.cos(angle) * far, y: y + Math.sin(angle) * far, harder };
  lunge(world, ball, def.carries, angle);
  for (const weight of ball.weights) weight.struck = [];
  gun.sinceShot = 0;
  gun.shotAngle = angle;
  tally.armShots[slot] += 1;
  tally.ballThrows += 1;
}

/** Where in the swing a weight has its place, which it left and comes back to: short of a wall, as it swings. */
function placeIn({ player, arena }: World, ball: Ball, def: BallDef, k: number): Point {
  const angle = ball.angle + (k * FULL_TURN) / def.weights;
  const room = def.breaks ? noCrates(arena) : arena;
  const far = clearRun(player, angle, def.radius, def.far, room);
  return { x: player.x + Math.cos(angle) * far, y: player.y + Math.sin(angle) * far };
}

/** They are all home from their flight, and the swing goes on. What a chain lies across as it does has been struck already. */
function takeBack(world: World, ball: Ball, { radius }: BallDef): void {
  ball.turned = 0;
  ball.thrown = null;
  for (const weight of ball.weights) {
    Object.assign(weight, { struck: [], back: false, spent: false, gave: -FULL_TURN });
    const across = meets(world, weight, radius, world.enemies, true);
    weight.struck = across.map((enemy) => ({ id: hurtId(enemy), at: 0 }));
  }
}

/** One step of it, out or on the way home. */
export function fly(
  world: World,
  slot: GearSlot,
  arm: GunSettings,
  def: BallDef,
  stats: MechStats,
): void {
  const { player, enemies, crates } = world;
  const { ball, up } = player.weapon.guns[slot];
  const { thrown } = ball;
  if (!thrown) return;
  const stride = def.throwSpeed / STEPS_PER_SECOND;
  const damage = Math.max(1, Math.round(def.thrownDamage * thrown.harder));
  let home = true;
  for (const [k, weight] of ball.weights.entries()) {
    // Let go, and it turns back where it is.
    if (!up && !weight.back) Object.assign(weight, { back: true, struck: [] });
    const to = weight.back ? placeIn(world, ball, def, k) : thrown;
    const distance = Math.hypot(to.x - weight.x, to.y - weight.y);
    const angle = Math.atan2(to.y - weight.y, to.x - weight.x);
    const arena = def.breaks ? noCrates(world.arena) : world.arena;
    const most = Math.min(stride, distance);
    // On the way home it is dragged over whatever is between, and hurts nothing behind it.
    const run = weight.back ? most : clearRun(weight, angle, def.radius, most, arena);
    weight.x += Math.cos(angle) * run;
    weight.y += Math.sin(angle) * run;
    if (def.breaks && !weight.back) smashUnder(crates, weight, def.radius);
    let struck = false;
    if (!weight.spent) {
      for (const enemy of meets(world, weight, def.radius, enemies)) {
        if (weight.back && !isClear(player, enemy, 0, world.arena)) continue;
        weight.struck.push({ id: hurtId(enemy), at: 0 });
        const from = weight.back
          ? { x: 2 * enemy.x - player.x, y: 2 * enemy.y - player.y }
          : player;
        meleeHit(world, arm, enemy, damage, from, stats, guardOnce(weight.struck.length === 1));
        struck = true;
      }
    }
    home &&= weight.back && distance <= stride;
    if (weight.back) continue;
    const over = run < most || distance <= stride;
    if (def.burst && (struck || over)) burst(world, arm, def.burst, weight, stats);
    if (over || (def.burst && struck)) {
      weight.spent = def.burst !== undefined;
      weight.back = true;
      weight.struck = [];
    }
  }
  if (def.breaks) settleCrates(world);
  if (home) takeBack(world, ball, def);
}

/** It bursts where it lands: everything near is struck, and crates break. */
function burst(
  world: World,
  arm: GunSettings,
  { radius, damage }: NonNullable<BallDef['burst']>,
  { x, y }: Weight,
  stats: MechStats,
): void {
  const at = { x, y };
  if (drawBurst(world, at, { radius, damage: damage * hitScale(world.player, stats) })) return;
  noteBlow(world, 'burst', at, radius);
  world.tally.ballBursts += 1;
  smashNear(world.crates, x, y, radius);
  const struck = new Set<number>();
  for (const enemy of world.enemies) {
    if (!isTarget(enemy, world.tuning.enemies) || struck.has(hurtId(enemy))) continue;
    if (Math.hypot(enemy.x - x, enemy.y - y) >= radius + enemy.def.radius) continue;
    if (!isClear(at, enemy, 0, noCrates(world.arena))) continue;
    struck.add(hurtId(enemy));
    // It comes from beside them and above, so no plate stops it.
    meleeHit(world, arm, enemy, damage, null, stats, { guard: 0 });
  }
}
