import type { BallDef } from '../data/meleeSchemas';
import type { Point } from '../data/schemas';
import { noCrates } from './arena';
import { fly, throwOut } from './ballFlight';
import { ballShare, dropBall, FULL_TURN, meets, ONCE, type Ball, type Weight } from './ballWeights';
import type { MechStats } from './build';
import { gatherSpeed, withSpeed } from './carry';
import { settleCrates, smashUnder } from './crates';
import { fireRateScale } from './frameRates';
import { addShotHeat } from './heat';
import { guardOnce, meleeHit } from './meleeHit';
import { hurtId } from './pair';
import { clearRun } from './sight';
import type { GearSlot } from './slots';
import { STEPS_PER_SECOND, stepsIn } from './time';
import type { GunSettings } from './weapon';
import type { World } from './world';

/**
 * A weight on a chain (plan, Phase 12: the Wrecking ball). While the trigger
 * is held it swings round the mech, ever wider, faster and harder. At its widest
 * it flies to where you point each time it comes round to there, and is hauled
 * back into the swing. Let go, it comes in. The chain never reaches through a wall
 * or cover: it swings short of them, and turns back there on its way out.
 */

const RADIANS = Math.PI / 180;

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
  if (!ball.thrown) {
    // A press alone still swings it across what is in front of you.
    const begun = ball.wind > 0 && ballShare(ball, def) < 1 && ball.turned < leastTurn(world);
    const goesOn = up || begun;
    if (goesOn) ball.wind = Math.min(ball.wind + 1, Math.ceil(stepsIn(def.upMs)));
    else if (ball.wind > 0) comeIn(world, ball, def);
    if (ball.wind <= 0) return;
    if (!swing(world, slot, arm, def, { aimAt, counts: goesOn }, stats) || !up) return;
    throwOut(world, slot, def, aimAt);
  }
  fly(world, slot, arm, def, stats);
}

const leastTurn = ({ tuning }: World): number => tuning.melee.ballLeastTurn * FULL_TURN;

/** It loses its swing, all of a full one in the time that takes, and hangs from the arm again at the end. */
function comeIn(world: World, ball: Ball, def: BallDef): void {
  const steps = Math.max(1, stepsIn(world.tuning.melee.ballInMs));
  ball.wind -= Math.max(1, stepsIn(def.upMs) / steps);
  // It has had the turn a press is good for.
  ball.turned = Math.max(ball.turned, leastTurn(world));
  if (ball.wind <= 0) dropBall(ball);
}

/** One step of the swing, which `counts` but while it comes in. Returns whether it has come round to where you point, at its widest. */
function swing(
  world: World,
  slot: GearSlot,
  arm: GunSettings,
  def: BallDef,
  { aimAt, counts }: { readonly aimAt: Point | null; readonly counts: boolean },
  stats: MechStats,
): boolean {
  const { player, enemies, crates, tuning, tally } = world;
  const gun = player.weapon.guns[slot];
  const { ball } = gun;
  const way = slot === 'leftArm' ? -1 : 1;
  // It starts to one side of your aim, and goes across it at once.
  if (ball.turned === 0 && ball.weights.length === 0) {
    ball.angle = player.aim - way * tuning.melee.ballStartDeg * RADIANS;
  }
  const share = ballShare(ball, def);
  const { ballStartShare } = tuning.melee;
  // At the rate the core and the legs have every arm at, as a gun's trigger is.
  const rate = arm.fireRate * fireRateScale(world, stats);
  const plain = (rate * (ballStartShare + (1 - ballStartShare) * share)) / STEPS_PER_SECOND;
  // What your speed adds to it costs no heat.
  const turns = plain * withSpeed(def.carries?.quicker, ball.carried);
  const before = ball.turned;
  const bearing = aimAt ? Math.atan2(aimAt.y - player.y, aimAt.x - player.x) : player.aim;
  const toAim = ahead(ball.angle, bearing, way);
  ball.turned += turns * FULL_TURN;
  ball.angle += turns * FULL_TURN * way;
  addShotHeat(player.weapon.heat, arm.heatPerShot * plain, stats.heat);
  // One whoosh for each weight that comes round.
  const apart = FULL_TURN / def.weights;
  const round = Math.floor(before / apart) !== Math.floor(ball.turned / apart);
  if (counts && (round || before === 0)) {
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
  const comesRound = share >= 1 && toAim <= turns * FULL_TURN;
  return comesRound && ball.turned >= tuning.melee.ballAgainTurn * FULL_TURN;
}

/** How far it still has to go round to reach a bearing, in radians from 0 to a whole turn. */
function ahead(angle: number, bearing: number, way: number): number {
  const off = ((bearing - angle) * way) % FULL_TURN;
  return off < 0 ? off + FULL_TURN : off;
}
