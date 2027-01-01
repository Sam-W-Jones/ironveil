import Phaser from 'phaser';
import { tuning } from '../config/tuning';
import { abilitiesOf, type AbilityState } from '../sim/abilities';
import { pipsLeft } from '../sim/armour';
import { SLOT_NAMES } from '../sim/build';
import { dashesLeft, nextCharge } from '../sim/dash';
import { drainShare } from '../sim/guard';
import { floorShare, heatShare, isOverheated } from '../sim/heat';
import { statsOf, type World } from '../sim/world';
import type { Point } from '../data/schemas';
import { flashStrength } from '../stage/effects';
import type { StageView } from '../stage/space';
import { toColor } from './color';
import { DoorSignView } from './doorSignView';
import { clearOf, edgeMark } from './edgeMarks';
import { drawHeatSteps } from './gearHud';
import {
  barX,
  blockBox,
  type Box,
  HUD_ROWS,
  hudRows,
  labelPx,
  markX,
  pipSpan,
  rowY,
  type HudRow,
} from './hudLayout';
import { NoteView } from './hudNoteView';
import { shade } from './hudShade';
import { fitScreen } from './overlay';
import { RunHud, type HudWords } from './runHud';

/**
 * The HUD, drawn over the game in screen space, in the refit bay's thin bars
 * and lettering. It is a scene of its own, so its camera never follows or
 * leans. In the bottom-left corner, on a dark backing, it has a row each for
 * the parts, the armour pips, the heat, the dash and, with a back part that
 * has one, its ability.
 */
export class HudScene extends Phaser.Scene {
  private graphics?: Phaser.GameObjects.Graphics;
  private run?: RunHud;
  private notes?: NoteView;
  private signs?: DoorSignView;
  private readonly labels = new Map<HudRow, Phaser.GameObjects.Text>();
  /** The canvas's pixels for each of the view's, as the labels were last drawn for. */
  private sharpness = 0;

  /**
   * `world` gives the game's world, once it exists, `pixels` the canvas's
   * pixels for each of the view's, `view` what the camera sees of the room,
   * and `words` what to call the keys and the hint to show.
   */
  constructor(
    private readonly world: () => World | undefined,
    private readonly pixels: () => number,
    private readonly view: () => StageView,
    private readonly words: (world: World, frameMs: number) => HudWords,
  ) {
    super({ key: 'Hud', active: true });
  }

  create(): void {
    this.graphics = this.add.graphics();
    for (const row of HUD_ROWS) {
      this.labels.set(row, this.add.text(0, 0, row, { fontFamily: FONT }).setOrigin(0, 0.5));
    }
    this.run = new RunHud(this, FONT);
    this.notes = new NoteView(this, FONT);
    this.signs = new DoorSignView(this, FONT);
  }

  update(_time: number, frameMs: number): void {
    const world = this.world();
    const g = this.graphics;
    if (!world || !g) return;
    fitScreen(this.cameras.main, this.pixels());
    const { dash, weapon, armour, build, guard } = world.player;
    const look = tuning.hud;
    const stats = statsOf(world);
    g.clear();
    const abilities = abilitiesOf(world.player, stats);
    const rows = hudRows(abilities.length > 0, stats.guard.most > 0);
    const pixels = this.pixels();
    // Text is drawn once at a size, so a sharper canvas needs it drawn again.
    const redraw = pixels !== this.sharpness;
    this.sharpness = pixels;
    const notes = this.notes?.update(world, frameMs) ?? 0;
    shade(g, blockBox(tuning, rows, notes), tuning);
    this.write(rows, pixels, redraw);
    if (this.run) this.run.taken = this.notes?.reach ?? 0;
    this.run?.draw(g, world, this.words(world, frameMs), frameMs, pixels, redraw);
    if (redraw) {
      this.notes?.sharpen(pixels);
      this.signs?.sharpen(pixels);
    }
    const foot = this.run?.foot ?? EMPTY;
    const map = this.run?.map;
    const inUse = [blockBox(tuning, rows, notes), foot, ...(map ? [map] : [])];
    const { banner = null } = this.run ?? {};
    const busy = banner ? [...inUse, banner] : inUse;
    const signs = this.signs?.draw(g, world, this.view(), busy, frameMs) ?? [];
    this.notes?.draw(world, this.view(), rows, [foot, ...(map ? [map] : []), ...signs], banner);
    this.point(g, world, inUse);
    const x = barX(tuning);
    const at = (row: HudRow): number => rowY(tuning, rows, row);
    const bar = (row: HudRow, share: number, colour: string): void => {
      const top = at(row) - look.barHeight / 2;
      g.fillStyle(toColor(look.trackColor));
      g.fillRect(x, top, look.barWidth, look.barHeight);
      g.fillStyle(toColor(colour));
      g.fillRect(x, top, look.barWidth * share, look.barHeight);
    };

    // The dashes and the abilities fill as they recharge, and light up once
    // ready. Each bar is in as many pieces as there are of them to charge.
    const { charges } = stats.dash;
    const whole = dashesLeft(dash, stats.dash);
    const part = (row: HudRow, i: number, of: number, share: number, colour: string): void => {
      const piece = pipSpan(tuning, i, of);
      const top = at(row) - look.barHeight / 2;
      g.fillStyle(toColor(look.trackColor));
      g.fillRect(piece.x, top, piece.width, look.barHeight);
      g.fillStyle(toColor(colour));
      g.fillRect(piece.x, top, piece.width * share, look.barHeight);
    };
    for (let i = 0; i < charges; i++) {
      const share = i < whole ? 1 : i === whole ? nextCharge(dash, stats.dash) : 0;
      part('DASH', i, charges, share, share >= 1 ? look.readyColor : look.chargingColor);
    }
    abilities.forEach(({ charge, active, passive, kind }, i) => {
      const lit = active || passive || charge >= 1;
      const colour = lit ? abilityColour(kind) : look.chargingColor;
      part('ABILITY', i, abilities.length, active ? 1 : charge, colour);
    });
    // One is called by its name. Several, which Q uses together, have no room for theirs.
    const word = abilities.length === 1 ? abilities[0].kind.toUpperCase() : 'ABILITY';
    this.labels.get('ABILITY')?.setText(word);

    // The heat turns red while an overheat locks the arms. Its left end, as
    // far as the parts' standing heat reaches, is darker: it never cools below.
    const hot = isOverheated(weapon.heat) ? look.overheatColor : look.heatColor;
    bar('HEAT', heatShare(weapon.heat, stats.heat), hot);
    const floor = floorShare(stats.heat);
    if (floor > 0) {
      g.fillStyle(toColor(look.heatFloorColor));
      g.fillRect(x, at('HEAT') - look.barHeight / 2, look.barWidth * floor, look.barHeight);
    }
    drawHeatSteps(g, x, at('HEAT'), heatShare(weapon.heat, stats.heat), stats, tuning);

    // The bar in as many pieces as there are pips. Those lost show their track, from the right.
    const { pips } = stats.armour;
    const left = pipsLeft(armour, stats.armour);
    for (let i = 0; i < pips; i++) {
      g.fillStyle(toColor(i < left ? look.pipColor : look.trackColor));
      const pip = pipSpan(tuning, i, pips);
      g.fillRect(pip.x, at('ARMOUR') - look.pipHeight / 2, pip.width, look.pipHeight);
    }

    // Your guard in the same way, each piece a segment: the last runs down as they go.
    for (let i = 0; i < stats.guard.most; i++) {
      const left = i === guard.segments - 1 ? drainShare(guard, stats.guard) : 1;
      part('GUARD', i, stats.guard.most, i < guard.segments ? left : 0, tuning.bullets.playerColor);
    }

    // A mark for each slot, in slot order: lit while its part works, dark
    // once it is offline, an outline where the slot is empty. The one the
    // last hit took starts in the hit colour and fades.
    const size = look.slotSize;
    const top = at('PARTS') - size / 2;
    const lost = flashStrength(armour.sinceHit, look.lostFlashMs);
    SLOT_NAMES.forEach((slot, i) => {
      const x = markX(tuning, i);
      if (build[slot] === null) {
        // Inside the mark's square, so it is no bigger than a lit one.
        g.lineStyle(1, toColor(look.slotEmptyColor));
        g.strokeRect(x + 0.5, top + 0.5, size - 1, size - 1);
        return;
      }
      g.fillStyle(toColor(armour.offline[slot] ? look.slotOfflineColor : look.slotColor));
      g.fillRect(x, top, size, size);
      if (slot === armour.lastLost && lost > 0) {
        g.fillStyle(toColor(tuning.mech.hitColor), lost);
        g.fillRect(x, top, size, size);
      }
    });
  }

  /** Points at each enemy that is outside the view, so that a room never seems empty while it is not. */
  private point(g: Phaser.GameObjects.Graphics, world: World, panels: readonly Box[]): void {
    const { edgeColor, edgeSize } = tuning.runHud;
    const view = this.view();
    const arrow = (at: Point, radius: number, size: number, colour: string): void => {
      const first = edgeMark(at, radius, view, tuning);
      if (!first) return;
      // Out from under the status panel and the map, where it could hardly be seen.
      const { x, y, angle, strength } = clearOf(first, panels, size, view, tuning.runHud.edgeInset);
      const cos = Math.cos(angle) * size;
      const sin = Math.sin(angle) * size;
      g.fillStyle(toColor(colour), strength);
      g.fillTriangle(
        x + cos,
        y + sin,
        x - cos * 0.6 - sin * 0.8,
        y - sin * 0.6 + cos * 0.8,
        x - cos * 0.6 + sin * 0.8,
        y - sin * 0.6 - cos * 0.8,
      );
    };
    for (const enemy of world.enemies) {
      const size = edgeSize * (enemy.def.rank === 'boss' ? 2 : 1);
      arrow(enemy, enemy.def.radius, size, edgeColor);
    }
    // A mech of yours across the room can be hit too, so you should know where it is.
    for (const double of world.player.strange.doubles) {
      arrow(double, tuning.player.bodyRadius, edgeSize, tuning.bullets.playerColor);
    }
  }

  /** Puts the labels beside the rows shown. */
  private write(rows: readonly HudRow[], pixels: number, redraw: boolean): void {
    const look = tuning.hud;
    const size = labelPx(tuning);
    for (const [row, label] of this.labels) {
      label.setVisible(rows.includes(row));
      if (redraw) label.setResolution(pixels);
      if (!label.visible) continue;
      if (label.style.fontSize !== `${size}px`) label.setFontSize(size);
      if (label.style.color !== look.textColor) label.setColor(look.textColor);
      label.setPosition(look.margin, rowY(tuning, rows, row));
    }
  }
}

const FONT = 'Montserrat, sans-serif';

const EMPTY = { left: 0, top: 0, right: 0, bottom: 0 };

const abilityColour = (kind: AbilityState['kind']): string =>
  ({
    pulse: tuning.pulse.color,
    vent: tuning.gear.ventColor,
    aegis: tuning.bullets.playerColor,
    stillness: tuning.pulse.color,
    rush: tuning.bullets.playerColor,
    exchange: tuning.bullets.playerColor,
    // These hold your own shots.
    rack: tuning.bullets.playerColor,
    bank: tuning.bullets.playerColor,
    drones: tuning.bullets.playerColor,
    lift: tuning.bullets.playerColor,
  })[kind];
