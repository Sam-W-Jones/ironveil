import type { MechStats } from './build';
import { stepBeams } from './beams';
import { coolBanks } from './bank';
import { stepCradles, stepScreen } from './cradle';
import { noteCouplings } from './couplings';
import { burnCrossing } from './crossing';
import { giveCharge } from './dash';
import { noteDash } from './dashPlaces';
import { stepDisc } from './discus';
import { isTarget } from './enemy';
import { settleFrost } from './frost';
import { ageFlares, flare } from './gear';
import { leaveHeaps, takeHeaps } from './heaps';
import { steerHunters } from './hunters';
import type { PlayerInput } from './player';
import { hotStep, stepBloom } from './pyrometer';
import { stepRacks } from './rack';
import { relayMarks } from './struck';
import { stepsIn } from './time';
import { openWeakSpots } from './weakSpot';
import { stepWards } from './wards';
import { headAs } from './worn';
import type { World } from './world';

/**
 * The heads, back parts and couplings of Phase 12, in the places of a step
 * where they belong. Each rule is in a file of its own, and world.ts calls only
 * these. `up` is whether the mech is on its feet.
 */

/** Before the arms fire: what you ask for is noted, and what runs by itself runs. */
export function stepGear(world: World, input: PlayerInput, up: boolean, stats: MechStats): void {
  const { player, tally } = world;
  const { gear } = player;
  gear.aimAt = input.aimAt && { x: input.aimAt.x, y: input.aimAt.y };
  gear.held = input.fire && up;
  gear.free = gear.held ? 0 : gear.free + 1;
  const far = Math.hypot(input.moveX, input.moveY);
  const long = Math.max(1, far);
  gear.steer = far > 0 ? { x: input.moveX / long, y: input.moveY / long } : null;
  gear.cold = Math.max(0, gear.cold - 1);
  if (gear.follow && --gear.follow.left <= 0) gear.follow = null;
  if (gear.greet && --gear.greet.left <= 0) gear.greet = null;
  ageFlares(world.field);
  noteCouplings(tally, stats.couplings);
  noteDash(world, stats);
  stepRacks(world, input.ability && up, up, stats);
  stepCradles(world, input.ability && up, stats);
  coolBanks(world, stats);
  steerHunters(world);
  stepDisc(world);
  if (up) takeHeaps(world);
}

/** Before your bullets hit: what hurts by itself. Returns the hits. */
export function strikeGear(world: World, up: boolean, stats: MechStats): number {
  openWeakSpots(world, stats);
  const hits = stepBeams(world, stats);
  return up ? hits + burnCrossing(world, stats) + stepBloom(world, stats) : hits;
}

/** After the bullets have moved and before one can hit you: what keeps them off. */
export function guardGear(world: World, up: boolean, stats: MechStats): void {
  settleFrost(world);
  stepWards(world);
  if (up) stepScreen(world, stats);
}

/** What your parts make of the dead of a step, who are in `world.dead`. */
export function gearKills(world: World, stats: MechStats, wasHot: boolean): void {
  const { player, dead, enemies, tuning } = world;
  leaveHeaps(world, stats);
  relayMarks(world, stats);
  const coolant = headAs(stats, 'coolant');
  if (coolant?.coldMs !== undefined) {
    player.gear.cold = Math.ceil(stepsIn(coolant.coldMs));
    flare(world, 'cold', player);
  }
  if (coolant?.freeze) {
    const { radius, ms } = coolant.freeze;
    for (const { x, y } of dead) {
      flare(world, 'freeze', { x, y }, radius);
      for (const enemy of enemies) {
        if (Math.hypot(enemy.x - x, enemy.y - y) > radius + enemy.def.radius) continue;
        if (enemy.def.rank === 'boss' || !isTarget(enemy, tuning.enemies)) continue;
        enemy.frozen = Math.max(enemy.frozen, Math.ceil(stepsIn(ms)));
      }
    }
  }
  if (!wasHot || player.dash.spent === 0) return;
  giveCharge(player.dash, 1);
  flare(world, 'whiteHeat', player);
}

/** Whether a kill now would give back a dash: the arms are at the pyrometer's last step. */
export function isWhiteHot(world: World, stats: MechStats): boolean {
  const { whiteHeat, steps } = headAs(stats, 'pyrometer') ?? { whiteHeat: false, steps: [] };
  return whiteHeat && hotStep(world, stats) === steps.at(-1);
}
