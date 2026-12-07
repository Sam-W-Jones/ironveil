import Phaser from 'phaser';
import { tuning, type Tuning } from '../config/tuning';
import { dashCharge } from '../sim/dash';
import type { World } from '../sim/world';
import { toColor } from './color';

/**
 * The HUD, drawn over the game in screen space. It is a scene of its own, so
 * its camera never follows or leans. For now it shows only the dash bar;
 * armour pips and heat arrive in later tasks. It never shows text.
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
    const charge = dashCharge(world.player.dash, world.tuning.dash);
    drawDashBar(this.graphics, charge, tuning.hud, tuning.view.height);
  }
}

/**
 * The dash bar in the bottom-left corner. It empties when a dash begins,
 * fills as the dash recharges, and changes colour once a dash is ready.
 */
function drawDashBar(
  g: Phaser.GameObjects.Graphics,
  charge: number,
  look: Tuning['hud'],
  viewHeight: number,
): void {
  const x = look.margin;
  const y = viewHeight - look.margin - look.dashHeight;
  const ready = charge >= 1;
  g.clear();
  g.fillStyle(toColor(look.trackColor));
  g.fillRect(x, y, look.dashWidth, look.dashHeight);
  g.fillStyle(toColor(ready ? look.dashReadyColor : look.dashChargingColor));
  g.fillRect(x, y, look.dashWidth * charge, look.dashHeight);
}
