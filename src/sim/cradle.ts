import type { Point } from '../data/schemas';
import type { MechStats } from './build';
import { isPhantom, removeBullet, setMaker } from './bullets';
import { isTarget } from './enemy';
import { flare, nearestTo } from './gear';
import { hitScale } from './hitScale';
import { hurtId } from './pair';
import { fireVolley } from './patterns';
import type { Player } from './player';
import { GEAR_SLOTS } from './slots';
import { stepsIn } from './time';
import { backAs } from './worn';
import type { World } from './world';

/**
 * The drone cradle. Its own drone, and what every drone fires, are in armed.ts.
 * Here are its two upgrades: drones that fly ahead of you and eat shots while
 * you hold your fire, and drones Q sends off to burst.
 */

/** How many drones you have. */
export const dronesOf = ({ guns }: Pick<MechStats, 'guns'>): number =>
  GEAR_SLOTS.filter((slot) => guns[slot]?.family === 'drone' && guns[slot].auto !== undefined)
    .length;

/** How far apart drones fly side by side. */
const ABREAST = 34;

/** Where each of `count` drones is while they screen you. */
export function screenSpots({ x, y, aim }: Player, count: number, ahead: number): Point[] {
  const [cos, sin] = [Math.cos(aim), Math.sin(aim)];
  return Array.from({ length: count }, (_, k) => {
    const side = (k - (count - 1) / 2) * ABREAST;
    return { x: x + cos * ahead - sin * side, y: y + sin * ahead + cos * side };
  });
}

/** The screen that is up now, or null: while the trigger is let go and the drones are here. */
export function screenNow({ player }: Pick<World, 'player'>, stats: MechStats) {
  if (player.gear.held) return null;
  for (const slot of GEAR_SLOTS) {
    const screen = backAs(stats, slot, 'cradle')?.screen;
    const { gear } = player.backs[slot];
    if (!screen || gear.away !== null) continue;
    return { ...screen, gear, spots: screenSpots(player, dronesOf(stats), screen.ahead) };
  }
  return null;
}

/** Lets the drones of a screen eat what comes near them, each in its turn. */
export function stepScreen(world: World, stats: MechStats): void {
  const { enemyBullets: bullets } = world;
  const screen = screenNow(world, stats);
  if (!screen) return;
  const { gear, spots, reach, everyMs } = screen;
  gear.sinceAte += 1;
  if (gear.sinceAte < stepsIn(everyMs) / Math.max(1, spots.length)) return;
  for (let i = bullets.count - 1; i >= 0; i--) {
    if (isPhantom(bullets, i)) continue;
    const near = reach + bullets.radius[i];
    const [bx, by] = [bullets.x[i], bullets.y[i]];
    if (!spots.some(({ x, y }) => Math.hypot(x - bx, y - by) < near)) continue;
    flare(world, 'eat', { x: bx, y: by });
    removeBullet(bullets, i);
    gear.sinceAte = 0;
    return;
  }
}

/** Sends the drones off when Q asks, and builds them again. */
export function stepCradles(world: World, pressed: boolean, stats: MechStats): void {
  const { player, content, enemies, tuning, playerBullets, arena, rng } = world;
  for (const slot of GEAR_SLOTS) {
    const { gear } = player.backs[slot];
    const expend = backAs(stats, slot, 'cradle')?.expend;
    if (!expend) {
      gear.away = null;
      continue;
    }
    if (gear.away !== null) {
      gear.away += 1;
      if (gear.away < stepsIn(expend.rebuildMs)) continue;
      gear.away = null;
      flare(world, 'built', player);
      continue;
    }
    const drone = content.patterns.get(expend.patternId);
    if (!pressed || !drone) continue;
    const foes = enemies.filter((enemy) => isTarget(enemy, tuning.enemies));
    const target = nearestTo(foes, player.gear.aimAt ?? player);
    const traits = target ? { seeks: hurtId(target) } : {};
    const hard = hitScale(player, stats);
    setMaker(playerBullets, 'drone');
    for (const { x, y } of screenSpots(player, dronesOf(stats), 0)) {
      const at = { x, y, facing: player.aim, reach: 0, target: player.gear.aimAt };
      const muzzle = { ...at, hard, traits };
      fireVolley(drone, 0, drone.damage, muzzle, playerBullets, arena, rng, null);
    }
    setMaker(playerBullets, null);
    gear.away = 0;
    flare(world, 'sent', player, 1, player.aim);
  }
}
