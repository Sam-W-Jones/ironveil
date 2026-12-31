import type { SawDef } from '../data/meleeSchemas';
import { circleMeetsArc, halfArc, type Arc } from './arc';
import { moveBody } from './body';
import type { MechStats } from './build';
import { isDead, isTarget, type Enemy } from './enemy';
import { stopsFrom } from './enemyHits';
import { fireRateScale } from './frameRates';
import { isHauled } from './haul';
import { addShotHeat } from './heat';
import { meleeHit } from './meleeHit';
import { hurtId } from './pair';
import { isClear } from './sight';
import type { GearSlot } from './slots';
import { cutBullets } from './sweep';
import { STEPS_PER_SECOND, stepsIn } from './time';
import { turnBack } from './turned';
import type { GunSettings } from './weapon';
import type { World } from './world';

/**
 * A saw (plan, Phase 12: the Rip saw). It bites whatever is in front for as
 * long as the trigger holds it there, harder the longer it has been in, and
 * goes where that goes, with you behind it. Its heat is for the bites: running
 * free it costs nothing.
 */
export interface Saw {
  /** Steps' worth of bite it has won. */
  bite: number;
  /** Steps until the next bite. */
  due: number;
  /** The enemy it is in, or null while it runs free. */
  on: number | null;
  /** Steps it will still keep its bite, after a kill. */
  keep: number;
}

export const createSaw = (): Saw => ({ bite: 0, due: 0, on: null, keep: 0 });

export function dropSaw(saw: Saw): void {
  Object.assign(saw, createSaw());
}

/** How hard it bites, from 0 to 1. */
export const sawShare = (saw: Saw, def: SawDef): number =>
  Math.min(1, saw.bite / Math.max(1, stepsIn(def.upMs)));

/** Runs the saw on one arm for one step. */
export function stepSaw(
  world: World,
  slot: GearSlot,
  arm: GunSettings,
  def: SawDef,
  stats: MechStats,
): void {
  const { player, tuning, tally } = world;
  const gun = player.weapon.guns[slot];
  const { saw } = gun;
  if (!gun.up) {
    dropSaw(saw);
    return;
  }
  const arc: Arc = {
    ...{ x: player.x, y: player.y, heading: player.aim },
    ...{ reach: def.reach, half: halfArc(def.arcDeg) },
  };
  const most = stepsIn(def.upMs);
  const found = inTeeth(world, arc);
  saw.due = Math.max(0, saw.due - 1);
  if (found.length === 0) {
    saw.on = null;
    if (saw.keep > 0) saw.keep -= 1;
    else saw.bite = Math.max(0, saw.bite - tuning.melee.sawFade);
    return;
  }
  const into = found.find((enemy) => hurtId(enemy) === saw.on) ?? nearest(found, arc);
  saw.on = hurtId(into);
  saw.bite = Math.min(most, saw.bite + 1);
  dragAlong(world, into, stats);
  if (def.wards) {
    const ward = { ...arc, reach: def.wards.radius, half: halfArc(def.wards.arcDeg) };
    cutBullets(world.enemyBullets, ward, (i) => turnBack(world, i));
  }
  if (saw.due > 0) return;
  // At the rate the core and the legs have every arm at, as a gun's trigger is.
  const rate = arm.fireRate * fireRateScale(world, stats);
  saw.due += STEPS_PER_SECOND / rate;
  gun.sinceShot = 0;
  gun.shotAngle = player.aim;
  tally.armShots[slot] += 1;
  addShotHeat(player.weapon.heat, arm.heatPerShot, stats.heat);
  const damage = def.damage * (1 + (def.times - 1) * sawShare(saw, def));
  // Its guard comes by the time it bites, however much is in it.
  let guard = 1000 / rate / tuning.guard.sawMs;
  for (const enemy of found) {
    meleeHit(world, arm, enemy, damage, null, stats, { guard });
    guard = 0;
    if (def.keepMs === undefined || !isDead(enemy)) continue;
    saw.bite = most;
    saw.keep = Math.ceil(stepsIn(def.keepMs));
  }
}

/** What its teeth can get into. They only grind on a plate. */
function inTeeth({ enemies, arena, tuning }: World, arc: Arc): Enemy[] {
  const found: Enemy[] = [];
  for (const enemy of enemies) {
    if (!isTarget(enemy, tuning.enemies)) continue;
    if (found.some((other) => hurtId(other) === hurtId(enemy))) continue;
    if (!circleMeetsArc(enemy.x, enemy.y, enemy.def.radius, arc)) continue;
    if (!isClear(arc, enemy, 0, arena)) continue;
    if (stopsFrom(enemy, arc)) enemy.sincePlateHit = 0;
    else found.push(enemy);
  }
  return found;
}

const gapTo = (enemy: Enemy, { x, y }: Arc): number =>
  Math.hypot(enemy.x - x, enemy.y - y) - enemy.def.radius;

const nearest = (enemies: readonly Enemy[], arc: Arc): Enemy =>
  enemies.reduce((best, enemy) => (gapTo(enemy, arc) < gapTo(best, arc) ? enemy : best));

/** It takes the mech along by as much as the enemy moved, and draws it up close. */
function dragAlong(world: World, enemy: Enemy, stats: MechStats): void {
  const { player, arena, tuning } = world;
  // A dash or a haul goes its own way.
  if (isHauled(player.haul)) return;
  const dx = enemy.x - player.x;
  const dy = enemy.y - player.y;
  const distance = Math.hypot(dx, dy);
  if (distance === 0) return;
  const { bodyRadius } = stats.player;
  const gap = distance - enemy.def.radius - bodyRadius - tuning.melee.gap;
  const pull = Math.max(0, Math.min(gap, tuning.melee.sawPull / STEPS_PER_SECOND)) / distance;
  const moveX = enemy.x - enemy.prevX + dx * pull;
  const moveY = enemy.y - enemy.prevY + dy * pull;
  moveBody(player, moveX, moveY, bodyRadius, arena);
}
