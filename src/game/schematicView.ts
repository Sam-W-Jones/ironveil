import type Phaser from 'phaser';
import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import { SLOT_KIND, SLOT_NAMES, type SlotName } from '../sim/build';
import { toColor } from './color';
import { lookOf, type MechLook } from './mechLook';
import { drawMech } from './mechView';
import type { BarView, Fitted, RefitModel } from './refitInfo';
import {
  attachPoint,
  barBox,
  boxAnchor,
  iconPoint,
  onScreen,
  partCentre,
  SCHEMATIC_ROTATION,
  schematicCentre,
  slotBox,
} from './refitLayout';

/** What the schematic draws in one frame. */
export interface SchematicFrame {
  readonly model: RefitModel;
  readonly bars: readonly BarView[];
  /** How far open the screen is, eased, from 0 to 1. */
  readonly open: number;
  /** How far a fitted part has slid on, eased, from 0 to 1. */
  readonly slide: number;
}

/** A Graphics object's place, turn and size, for drawing a mech part where the screen wants it. */
interface Pose {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
}

/** The mech colours with every part in one colour and no edge: the part on the floor. */
const inSalvageColour = (tuning: Tuning): Tuning['mech'] => {
  const tint = tuning.salvage.color;
  return { ...tuning.mech, bodyColor: tint, edgeColor: tint, barrelColor: tint, edgeWidth: 0 };
};

/**
 * The refit screen's drawing, over the dimmed room: the mech large and
 * facing up, a box for each slot with a line to where its part attaches,
 * the part on the floor at the top right, and the budget bars. Once the
 * part is fitted it slides from the top right onto the mech, and the part
 * it replaced falls away. RefitScene.ts adds the words.
 */
export class SchematicView {
  private readonly dim: Phaser.GameObjects.Graphics;
  private readonly frame: Phaser.GameObjects.Graphics;
  private readonly mech: Phaser.GameObjects.Graphics;
  private readonly outgoing: Phaser.GameObjects.Graphics;
  private readonly marks: Phaser.GameObjects.Graphics;
  private readonly incoming: Phaser.GameObjects.Graphics;
  /** What the part drawings last showed, so they are only drawn again when it changes. */
  private drawn = { mech: '', outgoing: '', incoming: '' };

  constructor(scene: Phaser.Scene) {
    // Later ones are drawn on top.
    this.dim = scene.add.graphics();
    this.frame = scene.add.graphics();
    this.mech = scene.add.graphics();
    this.outgoing = scene.add.graphics();
    this.marks = scene.add.graphics();
    this.incoming = scene.add.graphics();
  }

  private get all(): Phaser.GameObjects.Graphics[] {
    return [this.dim, this.frame, this.mech, this.outgoing, this.marks, this.incoming];
  }

  hide(): void {
    for (const g of this.all) g.setVisible(false);
  }

  draw(frame: SchematicFrame, tuning: Tuning, content: Content): void {
    const { model, open, slide } = frame;
    const look = tuning.refit;
    const { view } = tuning;
    const spread = tuning.arms.spread;
    const centre = schematicCentre(look, view);
    const scale = look.schematicScale;
    for (const g of this.all) g.setVisible(true).setAlpha(open);

    this.dim.clear();
    this.dim.fillStyle(toColor(view.background), look.dimAlpha);
    this.dim.fillRect(0, 0, view.width, view.height);

    // The mech as it stands: before the fit while choosing, after it once
    // fitted, without the part that is moving while it moves.
    const settled = model.fitting && model.after ? model.after : model.before;
    const moving = model.fitting && slide < 1 ? model.selected : null;
    const shown = lookOf(settled.build, content, settled.offline);
    const colours = { ...tuning.mech, edgeWidth: tuning.mech.edgeWidth / scale };
    const rest = new Set(SLOT_NAMES.filter((slot) => slot !== moving));
    this.drawPart(this.mech, 'mech', shown, colours, rest, spread);
    place(this.mech, { ...centre, scale });

    this.drawFrame(model, frame.bars, shown, slide, tuning);

    // The part it replaced falls away and fades.
    const gone = moving && model.before.build[moving] !== null ? moving : null;
    this.outgoing.setVisible(gone !== null);
    if (gone) {
      const before = lookOf(model.before.build, content, model.before.offline);
      this.drawPart(this.outgoing, 'outgoing', before, colours, new Set([gone]), spread);
      place(this.outgoing, { x: centre.x, y: centre.y + look.dropDistance * slide, scale });
      this.outgoing.setAlpha(open * (1 - slide));
    }

    // The part on the floor, at the top right until it is fitted, then
    // sliding onto its place on the mech.
    const slot = model.after && model.selected ? model.selected : firstOfKind(model);
    this.incoming.setVisible(slot !== null && slide < 1);
    if (slot === null || slide >= 1) return;
    const fitted: Fitted = {
      build: { ...model.before.build, [slot]: model.part.id },
      offline: { ...model.before.offline, [slot]: model.partOffline },
    };
    const partLook = lookOf(fitted.build, content, fitted.offline);
    const tint = inSalvageColour(tuning);
    this.drawPart(this.incoming, 'incoming', partLook, tint, new Set([slot]), spread);
    const middle = partCentre(slot, partLook, spread);
    const from = iconPoint(look, view);
    const to = onScreen(middle, centre, scale);
    const size = look.iconScale + (scale - look.iconScale) * slide;
    const at = { x: from.x + (to.x - from.x) * slide, y: from.y + (to.y - from.y) * slide };
    // Moves the drawing so the part's middle, not the mech's, lands on `at`.
    const offset = onScreen(middle, { x: 0, y: 0 }, size);
    place(this.incoming, { x: at.x - offset.x, y: at.y - offset.y, scale: size });
  }

  /** Draws some of a mech's parts on one of the part drawings, unless it already shows them. */
  private drawPart(
    g: Phaser.GameObjects.Graphics,
    which: keyof SchematicView['drawn'],
    look: MechLook,
    colours: Tuning['mech'],
    slots: ReadonlySet<SlotName>,
    spread: number,
  ): void {
    const key = JSON.stringify([look, colours, [...slots], spread]);
    if (this.drawn[which] === key) return;
    this.drawn[which] = key;
    drawMech(g, colours, look, spread, slots);
  }

  /** Draws the lines, the slot boxes, the marks where parts attach, and the budget bars. */
  private drawFrame(
    model: RefitModel,
    bars: readonly BarView[],
    shown: MechLook,
    slide: number,
    tuning: Tuning,
  ): void {
    const look = tuning.refit;
    const { view } = tuning;
    const centre = schematicCentre(look, view);
    const g = this.frame;
    const marks = this.marks;
    g.clear();
    marks.clear();
    const lineWidth = look.lineWidth;
    for (const slot of SLOT_NAMES) {
      const picked = slot === model.selected;
      const line = toColor(picked ? look.textColor : look.lineColor);
      const end = onScreen(
        attachPoint(slot, shown, tuning.arms.spread),
        centre,
        look.schematicScale,
      );
      const start = boxAnchor(slot, look, view);
      g.lineStyle(lineWidth, line);
      g.lineBetween(start.x, start.y, end.x, end.y);
      const box = slotBox(slot, look, view);
      g.fillStyle(toColor(view.background), 0.8);
      g.fillRect(box.x, box.y, box.width, box.height);
      g.lineStyle(lineWidth, picked ? toColor(tuning.salvage.color) : line);
      g.strokeRect(box.x, box.y, box.width, box.height);
      marks.lineStyle(lineWidth, line);
      if (picked) marks.fillStyle(toColor(look.textColor)).fillCircle(end.x, end.y, 3);
      else marks.strokeCircle(end.x, end.y, 3);
    }
    bars.forEach((bar, i) => drawBar(g, bar, barBox(i, look, view), slide, look));
  }
}

/** The first slot that takes the part's kind: where it is drawn when the slot picked cannot take it. */
function firstOfKind(model: RefitModel): SlotName | null {
  return SLOT_NAMES.find((slot) => SLOT_KIND[slot] === model.part.slot) ?? null;
}

/** Puts a part drawing where the screen wants it, facing up. */
function place(g: Phaser.GameObjects.Graphics, pose: Pose): void {
  g.setPosition(pose.x, pose.y).setRotation(SCHEMATIC_ROTATION).setScale(pose.scale);
}

/**
 * Draws a budget bar: the value now, then what the fit would add in the
 * gain colour or take off in the loss colour, anything past the limit in
 * the over colour, and a tick at the limit. Once the part is fitted, the
 * value slides to its new place.
 */
function drawBar(
  g: Phaser.GameObjects.Graphics,
  bar: BarView,
  box: { x: number; y: number; width: number; height: number },
  slide: number,
  look: Tuning['refit'],
): void {
  const at = (value: number): number =>
    box.x + (Math.min(Math.max(value, 0), bar.max) / bar.max) * box.width;
  const fill = (from: number, to: number, colour: string): void => {
    if (to <= from) return;
    g.fillStyle(toColor(colour));
    g.fillRect(at(from), box.y, at(to) - at(from), box.height);
  };
  fill(0, bar.max, look.trackColor);
  const value = bar.now + (bar.then - bar.now) * slide;
  const low = Math.min(value, bar.then);
  const high = Math.max(value, bar.then);
  fill(0, low, look.textColor);
  fill(low, high, bar.then > value ? look.gainColor : look.lossColor);
  if (bar.over) fill(bar.limit, Math.max(bar.then, bar.limit), look.overColor);
  g.fillStyle(toColor(look.textColor));
  g.fillRect(at(bar.limit) - 1, box.y - 3, 2, box.height + 6);
}
