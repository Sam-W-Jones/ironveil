import Phaser from 'phaser';
import { tuning } from '../config/tuning';
import { pipsLeft } from '../sim/armour';
import { SLOT_NAMES } from '../sim/build';
import { dashCharge } from '../sim/dash';
import { floorShare, heatShare, isOverheated } from '../sim/heat';
import { pulseCharge } from '../sim/pulse';
import { statsOf, type World } from '../sim/world';
import { flashStrength } from '../stage/effects';
import '../ui/fonts.css';
import { toColor } from './color';
import { barX, HUD_ROWS, hudRows, markX, pipSpan, rowY, type HudRow } from './hudLayout';
import { fitScreen } from './overlay';
import { RunHud } from './runHud';

/**
 * The HUD, drawn over the game in screen space, in the refit bay's thin bars
 * and lettering. It is a scene of its own, so its camera never follows or
 * leans. In the bottom-left corner it has a row each for the parts, the
 * armour pips, the heat, the dash and, with a back part fitted, its pulse.
 */
export class HudScene extends Phaser.Scene {
  private graphics?: Phaser.GameObjects.Graphics;
  private run?: RunHud;
  private readonly labels = new Map<HudRow, Phaser.GameObjects.Text>();
  /** The canvas's pixels for each of the view's, as the labels were last drawn for. */
  private sharpness = 0;

  /** `world` gives the game's world, once it exists, and `pixels` the canvas's pixels for each of the view's. */
  constructor(
    private readonly world: () => World | undefined,
    private readonly pixels: () => number,
  ) {
    super({ key: 'Hud', active: true });
  }

  create(): void {
    this.graphics = this.add.graphics();
    for (const row of HUD_ROWS) {
      this.labels.set(row, this.add.text(0, 0, row, { fontFamily: FONT }).setOrigin(0, 0.5));
    }
    // Text drawn before its font has loaded is in another one, and stays so until drawn again.
    void document.fonts.load(`12px ${FONT}`).then(() => (this.sharpness = 0));
    this.run = new RunHud(this, FONT);
  }

  update(_time: number, frameMs: number): void {
    const world = this.world();
    const g = this.graphics;
    if (!world || !g) return;
    fitScreen(this.cameras.main, this.pixels());
    const { dash, weapon, armour, pulse, build } = world.player;
    const look = tuning.hud;
    const stats = statsOf(world);
    g.clear();
    const rows = hudRows(stats.pulse !== null);
    const pixels = this.pixels();
    // Text is drawn once at a size, so a sharper canvas needs it drawn again.
    const redraw = pixels !== this.sharpness;
    this.sharpness = pixels;
    this.write(rows, pixels, redraw);
    this.run?.draw(g, world, frameMs, pixels, redraw);
    const x = barX(tuning);
    const at = (row: HudRow): number => rowY(tuning, rows, row);
    const bar = (row: HudRow, share: number, colour: string): void => {
      const top = at(row) - look.barHeight / 2;
      g.fillStyle(toColor(look.trackColor));
      g.fillRect(x, top, look.barWidth, look.barHeight);
      g.fillStyle(toColor(colour));
      g.fillRect(x, top, look.barWidth * share, look.barHeight);
    };

    // The dash and the pulse fill as they recharge, and light up once ready.
    const charge = dashCharge(dash, stats.dash);
    bar('DASH', charge, charge >= 1 ? look.readyColor : look.chargingColor);
    if (stats.pulse) {
      const share = pulseCharge(pulse, stats.pulse);
      bar('PULSE', share, share >= 1 ? tuning.pulse.color : look.chargingColor);
    }

    // The heat turns red while an overheat locks the arms. Its left end, as
    // far as the parts' standing heat reaches, is darker: it never cools below.
    const hot = isOverheated(weapon.heat) ? look.overheatColor : look.heatColor;
    bar('HEAT', heatShare(weapon.heat, stats.heat), hot);
    const floor = floorShare(stats.heat);
    if (floor > 0) {
      g.fillStyle(toColor(look.heatFloorColor));
      g.fillRect(x, at('HEAT') - look.barHeight / 2, look.barWidth * floor, look.barHeight);
    }

    // The bar in as many pieces as there are pips. Those lost show their track, from the right.
    const { pips } = stats.armour;
    const whole = pipsLeft(armour, stats.armour);
    for (let i = 0; i < pips; i++) {
      g.fillStyle(toColor(i < whole ? look.pipColor : look.trackColor));
      const pip = pipSpan(tuning, i, pips);
      g.fillRect(pip.x, at('ARMOUR') - look.pipHeight / 2, pip.width, look.pipHeight);
    }

    // A mark for each slot, in slot order: lit while its part works, dark
    // once it is offline, an outline where the slot is empty. The one the
    // last hit took starts in the hit colour and fades.
    const size = look.slotSize;
    const top = at('PARTS') - size / 2;
    const lost = flashStrength(armour.sinceHit, look.lostFlashMs);
    SLOT_NAMES.forEach((slot, i) => {
      const left = markX(tuning, i);
      if (build[slot] === null) {
        // Inside the mark's square, so it is no bigger than a lit one.
        g.lineStyle(1, toColor(look.slotEmptyColor));
        g.strokeRect(left + 0.5, top + 0.5, size - 1, size - 1);
        return;
      }
      g.fillStyle(toColor(armour.offline[slot] ? look.slotOfflineColor : look.slotColor));
      g.fillRect(left, top, size, size);
      if (slot === armour.lastLost && lost > 0) {
        g.fillStyle(toColor(tuning.mech.hitColor), lost);
        g.fillRect(left, top, size, size);
      }
    });
  }

  /** Puts the labels beside the rows shown. */
  private write(rows: readonly HudRow[], pixels: number, redraw: boolean): void {
    const look = tuning.hud;
    for (const [row, label] of this.labels) {
      label.setVisible(rows.includes(row));
      if (redraw) label.setResolution(pixels);
      if (!label.visible) continue;
      if (label.style.fontSize !== `${look.labelSize}px`) label.setFontSize(look.labelSize);
      if (label.style.color !== look.textColor) label.setColor(look.textColor);
      label.setPosition(look.margin, rowY(tuning, rows, row));
    }
  }
}

const FONT = 'Montserrat, sans-serif';
