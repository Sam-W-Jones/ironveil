import type { BallDef } from '../data/meleeSchemas';
import type { Point } from '../data/schemas';
import { noCrates } from './arena';
import { noteBlow } from './blows';
import type { MechStats } from './build';
import { gatherSpeed, lunge, withSpeed } from './carry';
import { drawBurst } from './collapse';
import { settleCrates, smashNear, smashUnder } from './crates';
import { isTarget, type Enemy } from './enemy';
import { fireRateScale } from './frameRates';
import { addShotHeat } from './heat';
import { moversMeet, type Mover } from './hits';
import { hitScale } from './hitScale';
import { guardOnce, meleeHit } from './meleeHit';
import { hurtId } from './pair';
import { clearRun, isClear } from './sight';
import type { GearSlot } from './slots';
import { STEPS_PER_SECOND, stepsIn } from './time';
import type { GunSettings } from './weapon';
import type { World } from './world';

/**
 * A weight on a chain (plan, Phase 12: the Wrecking ball). While the trigger
 * is held it swings round the mech, ever wider, faster and harder. Let go, it
 * flies to where you point and comes back. The chain never reaches through a
 * wall or cover: it swings short of them, and a throw turns back there.
 */

/** One weight. */
interface Weight extends Mover {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  /** What it has struck, and how far round it had gone by then, so that it strikes each once a turn. */
  struck: { id: number; at: number }[];
  /** Thrown, and on its way home. */
  back: boolean;
  /** It has burst, and does nothing more until it is home. */
  spent: boolean;
  /** How far round it had gone when it last gave guard: once a turn, whatever it meets. */
  gave: number;
}

export interface Ball {
  /** Steps it has been wound up. */
  wind: number;
  /** The way the first weight lies from the mech, and how far round it has gone, in radians. */
  angle: number;
  turned: number;
  /** Where the weights are, while they are off the arm. */
  weights: Weight[];
  /** Where it has been thrown, with what share of its full force and how many times as hard. Null while it swings. */
  thrown: Thrown | null;
  /** How much of your speed is in it, from 0 to 1: see carry.ts. */
  carried: number;
}

interface Thrown extends Point {
  readonly share: number;
  readonly harder: number;
}

export const createBall = (): Ball => ({
  ...{ wind: 0, angle: 0, turned: 0 },
  ...{ weights: [], thrown: null, carried: 0 },
});

/** It hangs from the arm again. */
export function dropBall(ball: Ball): void {
  ball.wind = 0;
  ball.turned = 0;
  ball.weights.length = 0;
  ball.thrown = null;
  ball.carried = 0;
}

const FULL_TURN = 2 * Math.PI;
/** It may strike the same enemy again once it is this share of a turn further on. */
const ONCE = 0.7;

/** The share of its wind-up it has. */
export const ballShare = (ball: Ball, def: BallDef): number =>
  Math.min(1, ball.wind / Math.max(1, stepsIn(def.upMs)));

/** Runs the weight on one arm for one step. */
export function stepBall(
  world: World,
  slot: GearSlot,
  arm: GunSettings,
  def: BallDef,
  aimAt: Point | null,
  stats: MechStats,
): void {
  const { ball, up } = world.player.weapon.guns[slot];
  for (const weight of ball.weights) {
    weight.prevX = weight.x;
    weight.prevY = weight.y;
  }
  gatherSpeed(world, ball, def.carries);
  if (!ball.thrown && up) swing(world, slot, arm, def, stats);
  else if (!ball.thrown && ball.wind > 0) letGo(world, ball, def, aimAt);
  if (ball.thrown) fly(world, slot, arm, def, stats);
}

function swing(
  world: World,
  slot: GearSlot,
  arm: GunSettings,
  def: BallDef,
  stats: MechStats,
): void {
  const { player, enemies, crates, tuning, tally } = world;
  const gun = player.weapon.guns[slot];
  const { ball } = gun;
  // It starts from behind you, on its own arm's side.
  if (ball.wind === 0) ball.angle = player.aim + Math.PI;
  ball.wind = Math.min(ball.wind + 1, Math.ceil(stepsIn(def.upMs)));
  const share = ballShare(ball, def);
  const { ballStartShare } = tuning.melee;
  // At the rate the core and the legs have every arm at, as a gun's trigger is.
  const rate = arm.fireRate * fireRateScale(world, stats);
  const plain = (rate * (ballStartShare + (1 - ballStartShare) * share)) / STEPS_PER_SECOND;
  // What your speed adds to it costs no heat.
  const turns = plain * withSpeed(def.carries?.quicker, ball.carried);
  const before = ball.turned;
  ball.turned += turns * FULL_TURN;
  ball.angle += turns * FULL_TURN * (slot === 'leftArm' ? -1 : 1);
  addShotHeat(player.weapon.heat, arm.heatPerShot * plain, stats.heat);
  // One whoosh for each weight that comes round.
  const apart = FULL_TURN / def.weights;
  if (Math.floor(before / apart) !== Math.floor(ball.turned / apart) || before === 0) {
    gun.sinceShot = 0;
    gun.shotAngle = player.aim;
    tally.armShots[slot] += 1;
  }
  const reach = def.near + (def.far - def.near) * share;
  const own = def.damage + (def.fullDamage - def.damage) * share;
  const damage = Math.round(own * withSpeed(def.carries?.harder, ball.carried));
  const arena = def.breaks ? noCrates(world.arena) : world.arena;
  for (let k = 0; k < def.weights; k++) {
    const angle = ball.angle + k * apart;
    const far = clearRun(player, angle, def.radius, reach, arena);
    const x = player.x + Math.cos(angle) * far;
    const y = player.y + Math.sin(angle) * far;
    const old = ball.weights.at(k);
    const weight: Weight = old ?? {
      x,
      y,
      prevX: x,
      prevY: y,
      struck: [],
      back: false,
      spent: false,
      gave: -FULL_TURN,
    };
    if (!old) ball.weights.push(weight);
    weight.x = x;
    weight.y = y;
    weight.struck = weight.struck.filter(({ at }) => ball.turned - at < FULL_TURN * ONCE);
    if (def.breaks) smashUnder(crates, weight, def.radius);
    for (const enemy of meets(world, weight, def.radius, enemies, true)) {
      weight.struck.push({ id: hurtId(enemy), at: ball.turned });
      const first = ball.turned - weight.gave >= FULL_TURN * ONCE;
      if (meleeHit(world, arm, enemy, damage, player, stats, guardOnce(first)) && first) {
        weight.gave = ball.turned;
      }
    }
  }
  if (def.breaks) settleCrates(world);
}

/** Whether a taut chain from the mech to a weight lies across an enemy, so that none is safe inside the swing. */
function onChain({ player }: World, { x, y }: Weight, enemy: Enemy): boolean {
  const [dx, dy] = [x - player.x, y - player.y];
  const [ex, ey] = [enemy.x - player.x, enemy.y - player.y];
  const share = (ex * dx + ey * dy) / Math.max(1, dx * dx + dy * dy);
  if (share < 0 || share > 1) return false;
  return Math.hypot(ex - dx * share, ey - dy * share) < enemy.def.radius;
}

/** The enemies a weight, or its chain as it swings, meets in this step that it has not struck already. */
const meets = (
  world: World,
  weight: Weight,
  radius: number,
  enemies: readonly Enemy[],
  chain = false,
): Enemy[] => {
  const found: Enemy[] = [];
  const known = new Set(weight.struck.map(({ id }) => id));
  for (const enemy of enemies) {
    if (!isTarget(enemy, world.tuning.enemies) || known.has(hurtId(enemy))) continue;
    const met = moversMeet(weight, enemy, radius + enemy.def.radius);
    if (!met && !(chain && onChain(world, weight, enemy))) continue;
    known.add(hurtId(enemy));
    found.push(enemy);
  }
  return found;
};

/** The trigger is let go: it flies to where you point, no nearer than it swings and no farther than its chain. */
function letGo(world: World, ball: Ball, def: BallDef, aimAt: Point | null): void {
  const { player, tuning } = world;
  const share = ballShare(ball, def);
  if (share < tuning.melee.ballLeastShare) {
    dropBall(ball);
    return;
  }
  const { x, y, aim } = player;
  const wanted = aimAt ? Math.hypot(aimAt.x - x, aimAt.y - y) : def.throwRange;
  const far = Math.min(def.throwRange, Math.max(def.far, wanted));
  const harder = withSpeed(def.carries?.harder, ball.carried);
  ball.thrown = { x: x + Math.cos(aim) * far, y: y + Math.sin(aim) * far, share, harder };
  lunge(world, ball, def.carries, aim, share);
  for (const weight of ball.weights) weight.struck = [];
}

function fly(world: World, slot: GearSlot, arm: GunSettings, def: BallDef, stats: MechStats): void {
  const { player, enemies, crates } = world;
  const { ball } = player.weapon.guns[slot];
  const { thrown } = ball;
  if (!thrown) return;
  const stride = def.throwSpeed / STEPS_PER_SECOND;
  const damage = Math.max(1, Math.round(def.thrownDamage * thrown.share * thrown.harder));
  for (const weight of ball.weights) {
    const to = weight.back ? player : thrown;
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
  ball.weights = ball.weights.filter(
    ({ back, x, y }) => !back || Math.hypot(x - player.x, y - player.y) > stride,
  );
  if (ball.weights.length === 0) dropBall(ball);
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
