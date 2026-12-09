import Phaser from 'phaser';
import { tuning, type Tuning } from '../config/tuning';
import { pipsLeft, type Armour } from '../sim/armour';
import { SLOT_NAMES, type Build } from '../sim/build';
import { dashCharge } from '../sim/dash';
import { floorShare, heatShare, isOverheated } from '../sim/heat';
import { pulseCharge } from '../sim/pulse';
import { statsOf, type World } from '../sim/world';
import { toColor } from './color';
import { flashStrength } from './effects';

/**
 * The HUD, drawn over the game in screen space. It is a scene of its own, so
 * its camera never follows or leans. In the bottom-left corner it shows,
 * from the bottom up, the dash bar with the pulse's bar beside it, the heat
 * bar with its floor, the armour pips and a mark for each slot's part. It
 * never shows text.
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
    const { dash, weapon, armour } = world.player;
    const look = tuning.hud;
    const g = this.graphics;
    const stats = statsOf(world);
    g.clear();
    // The dash bar, bottom left, empties when a dash begins, fills as the
    // dash recharges, and changes colour once a dash is ready.
    const dashY = tuning.view.height - look.margin - look.dashHeight;
    const charge = dashCharge(dash, stats.dash);
    const ready = charge >= 1;
    const dashColor = ready ? look.dashReadyColor : look.dashChargingColor;
    drawBar(g, look.margin, dashY, look.dashWidth, look.dashHeight, charge, dashColor, look);
    // With a back part fitted, its pulse's bar sits right of the dash bar and
    // fills the same way, in the pulse's colour once ready.
    if (stats.pulse) {
      const pulse = pulseCharge(world.player.pulse, stats.pulse);
      const pulseColor = pulse >= 1 ? tuning.pulse.color : look.dashChargingColor;
      const pulseX = look.margin + look.dashWidth + look.barGap;
      drawBar(g, pulseX, dashY, look.pulseWidth, look.dashHeight, pulse, pulseColor, look);
    }
    // The heat bar fills as the arms heat up, and changes colour while an
    // overheat locks them and the heat drains away. Its left end, as far as
    // the parts' standing heat reaches, is in a colour of its own: the heat
    // never cools below it.
    const heatY = dashY - look.barGap - look.heatHeight;
    const heat = heatShare(weapon.heat, stats.heat);
    const heatColor = isOverheated(weapon.heat) ? look.overheatColor : look.heatColor;
    drawBar(g, look.margin, heatY, look.heatWidth, look.heatHeight, heat, heatColor, look);
    const floor = floorShare(stats.heat);
    if (floor > 0) {
      g.fillStyle(toColor(look.heatFloorColor));
      g.fillRect(look.margin, heatY, look.heatWidth * floor, look.heatHeight);
    }
    // One square for each pip; those lost show only their track, from the right.
    const pipY = heatY - look.barGap - look.pipSize;
    const left = pipsLeft(armour, stats.armour);
    for (let i = 0; i < stats.armour.pips; i++) {
      const x = look.margin + i * (look.pipSize + look.pipGap);
      g.fillStyle(toColor(i < left ? look.pipColor : look.trackColor));
      g.fillRect(x, pipY, look.pipSize, look.pipSize);
    }
    drawSlotMarks(g, pipY - look.barGap - look.slotSize, world.player.build, armour);
  }
}

/**
 * One mark for each slot, in slot order, with its top at `y`: lit while its
 * part works, dark once the part is offline, an outline where the slot is
 * empty. The part the last hit took starts in the hit colour and fades.
 */
function drawSlotMarks(g: Phaser.GameObjects.Graphics, y: number, build: Build, armour: Armour) {
  const look = tuning.hud;
  const size = look.slotSize;
  const lost = flashStrength(armour.sinceHit, look.lostFlashMs);
  SLOT_NAMES.forEach((slot, i) => {
    const x = look.margin + i * (size + look.slotGap);
    if (build[slot] === null) {
      // Inside the mark's square, so it is no bigger than a lit one.
      g.lineStyle(1, toColor(look.slotEmptyColor));
      g.strokeRect(x + 0.5, y + 0.5, size - 1, size - 1);
      return;
    }
    g.fillStyle(toColor(armour.offline[slot] ? look.slotOfflineColor : look.slotColor));
    g.fillRect(x, y, size, size);
    if (slot === armour.lastLost && lost > 0) {
      g.fillStyle(toColor(tuning.mech.hitColor), lost);
      g.fillRect(x, y, size, size);
    }
  });
}

/** A bar with its top-left corner at (x, y): its track, then `share` of it filled, from 0 to 1. */
function drawBar(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  share: number,
  color: string,
  look: Tuning['hud'],
): void {
  g.fillStyle(toColor(look.trackColor));
  g.fillRect(x, y, width, height);
  g.fillStyle(toColor(color));
  g.fillRect(x, y, width * share, height);
}
