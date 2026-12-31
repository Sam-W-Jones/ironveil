import type { MechStats } from './build';
import { closestSquared } from './hits';
import { shedHeat } from './heat';
import { noteMiss } from './hitQuirks';
import { queryBulletGrid } from './grid';
import { isAegisUp, type Back } from './backs';
import type { BackStats } from './partStats';
import { GEAR_SLOTS } from './slots';
import { stepsIn } from './time';
import type { World } from './world';

/**
 * Grazes (plan, Phase 8): an enemy bullet that passes close by your hitbox and
 * misses sheds some heat and speeds your back part's recharge, so that going
 * near one can be worth it. graze in runTuning.ts has the numbers.
 *
 * A bullet counts once, in the step it begins to move away from you, after
 * its edge came within `reachPx` of your hitbox's edge while it was closing.
 * Each bullet keeps its mark in the store (`graze`), so that one that is slow,
 * or curves, or that you walk beside, never counts twice. Nothing counts while
 * you cannot be hit: the caller says so with `open`.
 */

/** One near miss, for the stage to show: where the bullet was, and how many steps ago. */
export interface Graze {
  readonly x: number;
  readonly y: number;
  /** Steps since it passed: 0 in the step it did. */
  age: number;
}

/** What a core that near misses cool gets from each, and when it overheats (Phase 12: a core's `coolsByGraze`). */
export interface CoolsByGraze {
  readonly heat: number;
  /** How much farther off one counts. */
  readonly reachScale: number;
  readonly lockScale: number;
}

/** A bullet's mark once it has counted. */
const COUNTED = -1;

/**
 * Counts and pays for the step's near misses, and forgets those that have
 * been shown. `open` is whether you could have been hit this step: not in a
 * dash, after a hit, while a boss falls or when a hit has just landed.
 */
export function stepGrazes(world: World, stats: MechStats, open: boolean): void {
  const { grazes, tuning } = world;
  for (const graze of grazes) graze.age += 1;
  const shown = stepsIn(tuning.graze.sparkMs);
  while (grazes.length > 0 && grazes[0].age > shown) grazes.shift();
  // A raised aegis takes whatever would have hit, so nothing near it counts.
  if (!open || isAegisUp(world.player.backs)) return;
  const { player, enemyBullets: bullets, enemyGrid: grid, found } = world;
  const reach = tuning.graze.reachPx * (stats.coolsByGraze?.reachScale ?? 1);
  const radius = stats.player.hitboxRadius;
  const moved = Math.hypot(player.x - player.prevX, player.y - player.prevY);
  const count = queryBulletGrid(
    grid,
    bullets,
    player.x,
    player.y,
    radius + reach + moved + grid.maxStep,
    found,
  );
  const stamp = world.tick + 1;
  for (let k = 0; k < count; k++) {
    const i = found[k];
    // Phantoms do no harm, a bullet at rest is a mine, and one that ends now was never passing.
    if (bullets.phantom[i] > 0 || bullets.graze[i] === COUNTED) continue;
    if (bullets.range[i] <= 0 || bullets.life[i] <= 0) continue;
    if (bullets.vx[i] === 0 && bullets.vy[i] === 0) continue;
    // Where it is against your hitbox at the start of the step, and how that changes over it.
    const startX = bullets.prevX[i] - player.prevX;
    const startY = bullets.prevY[i] - player.prevY;
    const driftX = bullets.x[i] - bullets.prevX[i] - (player.x - player.prevX);
    const driftY = bullets.y[i] - bullets.prevY[i] - (player.y - player.prevY);
    const edges = radius + bullets.radius[i];
    const gap = Math.sqrt(closestSquared(startX, startY, driftX, driftY)) - edges;
    // A bullet closing in on you, with its edge near enough, is marked for this step.
    if (gap > 0 && gap < reach && startX * driftX + startY * driftY < 0) bullets.graze[i] = stamp;
    // It counts in the first step it moves away, if it was marked in this or the last.
    const mark = bullets.graze[i];
    if (mark <= 0 || mark < world.tick) continue;
    const endX = startX + driftX;
    const endY = startY + driftY;
    if (endX * driftX + endY * driftY <= 0) continue;
    bullets.graze[i] = COUNTED;
    pay(world, stats, bullets.x[i], bullets.y[i]);
  }
}

/** What one near miss gives, and the note of it. */
function pay(world: World, stats: MechStats, x: number, y: number): void {
  const { player, tally, run, tuning } = world;
  shedHeat(player.weapon.heat, tuning.graze.heat + (stats.coolsByGraze?.heat ?? 0), stats.heat);
  noteMiss(world, stats);
  const steps = stepsIn(tuning.graze.rechargeMs);
  for (const slot of GEAR_SLOTS) {
    rechargeBack(player.backs[slot], stats.backs[slot], steps);
    if (stats.backs[slot].exchange) advance(player.strange.exchanges[slot], steps);
  }
  world.grazes.push({ x, y, age: 0 });
  tally.grazes += 1;
  if (stats.coolsByGraze) tally.strange.coolings += 1;
  if (run) run.stats.grazes += 1;
}

/**
 * Takes `steps` off a back part's recharge, if it has one that is
 * recharging: a stillness still at work, or a shield that is up, is not.
 */
function rechargeBack(back: Back, stats: BackStats, steps: number): void {
  const { pulse, vent, stillness, aegis, rush } = stats;
  advance(back.gear.press, steps);
  if (pulse) advance(back.pulse, steps);
  else if (vent) advance(back.vent, steps);
  else if (rush) advance(back.rush, steps);
  else if (stillness) {
    const done = stepsIn(stillness.slowMs + stillness.easeMs);
    if (back.still.age !== null && back.still.age >= done) advance(back.still, steps);
  } else if (aegis && back.aegis.down !== null) back.aegis.down += steps;
}

function advance(pulse: { age: number | null }, steps: number): void {
  if (pulse.age !== null) pulse.age += steps;
}
