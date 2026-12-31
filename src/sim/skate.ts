import type { MechStats } from './build';
import { isDown } from './armour';
import { addShotHeat, isOverheated } from './heat';
import { dashShare, isDashEnding, type Dash, type DashSettings } from './dash';
import type { Player } from './player';
import { STEPS_PER_SECOND } from './time';
import type { World } from './world';

/**
 * Skating (Phase 12: a dash's `skate`): hold dash as it ends and it does not.
 * The mech goes on at a share of the dash's speed, steered by the keys, for as
 * long as the button is held, and pays for it in heat. An overheat ends it. It
 * costs no charge beyond the first.
 */

/** Whether the dash is skating in this step, given whether the button is held. */
export function isSkating(player: Player, held: boolean, settings: DashSettings): boolean {
  if (!settings.skate || !held || isOverheated(player.weapon.heat)) return false;
  const { dash } = player;
  return dash.skating || (dash.age !== null && isDashEnding(dash, settings));
}

/** The share of the dash's speed the mech goes at once the dash is over and it skates on, and 1 before. */
export const skateSpeed = (dash: Dash, settings: DashSettings): number =>
  dash.skating && settings.skate && dashShare(dash, settings) === 0 ? settings.skate.speedShare : 1;

/** Takes the heat a step's skate costs. Run after the arms, so that a core that bursts as it overheats sees it. */
export function paySkate({ player }: World, stats: MechStats): void {
  const { skate } = stats.dash;
  if (!skate || !player.dash.skating || isDown(player.armour)) return;
  addShotHeat(player.weapon.heat, skate.heatPerSecond / STEPS_PER_SECOND, stats.heat);
}
