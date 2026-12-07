import Phaser from 'phaser';
import { tuning, type Tuning } from '../config/tuning';
import { dashCharge } from '../sim/dash';
import { heatShare, isOverheated } from '../sim/heat';
import type { World } from '../sim/world';
import { toColor } from './color';

/**
 * The HUD, drawn over the game in screen space. It is a scene of its own, so
 * its camera never follows or leans. It shows the dash bar and, above it,
 * the heat bar; armour pips arrive in a later task. It never shows text.
 */
export class HudScene extends Phaser.Scene {
  private readonly world: () => World | undefined;
  private graphics?: Phaser.GameObjects.Graphics;

  /** `world` gives the game's world, once it exists. */
  constructor(world: () => World | undefined) {
    super({ key: 'Hud', active: true });
    this.world = world;
  }

  create(): void {
    this.graphics = this.add.graphics();
  }

  update(): void {
    const world = this.world();
    if (!world || !this.graphics) return;
    const { dash, weapon } = world.player;
    const look = tuning.hud;
    const g = this.graphics;
    g.clear();
    // The dash bar, bottom left, empties when a dash begins, fills as the
    // dash recharges, and changes colour once a dash is ready.
    const dashY = tuning.view.height - look.margin - look.dashHeight;
    const charge = dashCharge(dash, world.tuning.dash);
    const ready = charge >= 1;
    const dashColor = ready ? look.dashReadyColor : look.dashChargingColor;
    drawBar(g, dashY, look.dashWidth, look.dashHeight, charge, dashColor, look);
    // The heat bar fills as the gun heats up, and changes colour while an
    // overheat locks the gun and the heat drains away.
    const heatY = dashY - look.barGap - look.heatHeight;
    const heat = heatShare(weapon.heat, world.tuning.heat);
    const heatColor = isOverheated(weapon.heat) ? look.overheatColor : look.heatColor;
    drawBar(g, heatY, look.heatWidth, look.heatHeight, heat, heatColor, look);
  }
}

/** A bar at the left margin, `y` from the top: its track, then `share` of it filled, from 0 to 1. */
function drawBar(
  g: Phaser.GameObjects.Graphics,
  y: number,
  width: number,
  height: number,
  share: number,
  color: string,
  look: Tuning['hud'],
): void {
  g.fillStyle(toColor(look.trackColor));
  g.fillRect(look.margin, y, width, height);
  g.fillStyle(toColor(color));
  g.fillRect(look.margin, y, width * share, height);
}
