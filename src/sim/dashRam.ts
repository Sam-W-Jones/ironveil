import type { MechStats } from './build';
import { smashUnder, settleCrates } from './crates';
import { dashShare, dashStepDistance, winCharge, type Dash, type DashSettings } from './dash';
import { isTarget, type Enemy } from './enemy';
import { harm, stopsFrom } from './enemyHits';
import { moversMeet } from './hits';
import { hitScale } from './hitScale';
import { hurtId } from './pair';
import type { World } from './world';

/**
 * A dash that hurts what it goes through (Phase 12: a dash's `ram`): each
 * enemy the body meets on the way, once a dash, and the first of them may win
 * charges back: see winCharge. One it has struck does not hurt you by touch until the dash is
 * over. A plate that faces the way you came from stops it, as it would a blade.
 */
export interface RamSettings {
  readonly damage: number;
  /** How many dash charges come back when it strikes anything. */
  readonly charges: number;
  /** Whether crates in the way break, and do not stop it. */
  readonly breaks: boolean;
}

/** Whether a ram is under way. */
const isRamming = (dash: Dash, settings: DashSettings): boolean =>
  settings.ram !== undefined && dashShare(dash, settings) > 0;

/** Strikes the enemies the dash met in this step. Returns how many it hurt. */
export function ramThrough(world: World, stats: MechStats): number {
  const { player, enemies, tuning } = world;
  const { dash } = player;
  if (dash.age === 0) dash.struck.length = 0;
  const { ram } = stats.dash;
  if (!ram || !isRamming(dash, stats.dash)) return 0;
  const from = { x: player.prevX, y: player.prevY };
  let hits = 0;
  for (const enemy of enemies) {
    if (!isTarget(enemy, tuning.enemies) || dash.struck.includes(hurtId(enemy))) continue;
    if (!moversMeet(player, enemy, stats.player.bodyRadius + enemy.def.radius)) continue;
    dash.struck.push(hurtId(enemy));
    if (stopsFrom(enemy, from)) {
      enemy.sincePlateHit = 0;
      continue;
    }
    harm(enemy, ram.damage * hitScale(player, stats), false, enemies);
    if (hits === 0 && dash.struck.length === 1) winCharge(dash, ram.charges, stats.dash);
    hits += 1;
  }
  return hits;
}

/** Whether an enemy has just been rammed, so that its touch does nothing. */
export const wasRammed = (dash: Dash, settings: DashSettings, enemy: Enemy): boolean =>
  isRamming(dash, settings) && dash.struck.includes(hurtId(enemy));

/** Breaks the crates a ram will meet in the coming step, so that nothing stops it there. */
export function ramCrates(world: World, stats: MechStats): void {
  const { player, crates } = world;
  const { dash } = player;
  if (!stats.dash.ram?.breaks || !isRamming(dash, stats.dash)) return;
  const far = dashStepDistance(dash, stats.dash);
  const ahead = { x: player.x + dash.dirX * far, y: player.y + dash.dirY * far };
  smashUnder(crates, ahead, stats.player.bodyRadius);
  settleCrates(world);
}
