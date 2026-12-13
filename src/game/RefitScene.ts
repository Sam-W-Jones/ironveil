import Phaser from 'phaser';
import { tuning } from '../config/tuning';
import type { Content } from '../data/content';
import { mechStats, SLOT_NAMES, type SlotName } from '../sim/build';
import type { World } from '../sim/world';
import {
  budgetBars,
  partHeading,
  partNumbers,
  refitModel,
  slotText,
  type BarView,
  type Fitted,
  type RefitModel,
} from './refitInfo';
import {
  barBox,
  ease,
  headingPoint,
  headingWidth,
  openShare,
  slideShare,
  slotAt,
  slotBox,
} from './refitLayout';
import { SchematicView } from './schematicView';

/** What the refit screen needs from the game. */
export interface RefitHost {
  /** The world, or undefined before the game has started. */
  world(): World | undefined;
  /** How far the present is between the world's last two steps, from 0 to 1. */
  stepFraction(): number;
  /** Picks a slot, as its number key would: for a click on its box. */
  pick(slot: SlotName): void;
}

/** The keys, at the foot of the screen. */
const KEYS = '1-6 or click: pick a slot     Enter, or the same slot again: fit     Esc: leave';

/**
 * The refit screen (plan, Phase 2): while the refit is open, the camera
 * zooms in on the mech (GameScene.ts) and this scene draws the schematic
 * over the dimmed room, with the part's name, what it does and its
 * numbers, what each slot holds, and the budget bars. It uses the
 * browser's monospace font. A click on a slot's box picks it.
 */
export class RefitScene extends Phaser.Scene {
  private readonly host: RefitHost;
  private readonly content: Content;
  private view?: SchematicView;
  private texts?: {
    heading: Phaser.GameObjects.Text;
    description: Phaser.GameObjects.Text;
    numbers: Phaser.GameObjects.Text;
    keys: Phaser.GameObjects.Text;
    slots: Phaser.GameObjects.Text[];
    barLabels: Phaser.GameObjects.Text[];
    barNumbers: Phaser.GameObjects.Text[];
  };
  /** What each text last showed, so it is only set out again when that changes. */
  private readonly written = new Map<Phaser.GameObjects.Text, string>();

  constructor(host: RefitHost, content: Content) {
    super({ key: 'Refit', active: true });
    this.host = host;
    this.content = content;
  }

  create(): void {
    this.view = new SchematicView(this);
    const text = (): Phaser.GameObjects.Text =>
      this.add.text(0, 0, '', { fontFamily: 'monospace' });
    const each = (count: number): Phaser.GameObjects.Text[] => Array.from({ length: count }, text);
    this.texts = {
      heading: text(),
      description: text(),
      numbers: text(),
      keys: text().setOrigin(0.5, 1),
      slots: each(SLOT_NAMES.length),
      barLabels: each(3).map((label) => label.setOrigin(1, 0.5)),
      barNumbers: each(3).map((numbers) => numbers.setOrigin(0, 0.5)),
    };
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (pointer: Phaser.Input.Pointer) =>
      this.click(pointer),
    );
  }

  update(): void {
    const world = this.host.world();
    const refit = world?.refit;
    const model = world && refitModel(world, this.content);
    if (!refit || !model || !this.view || !this.texts) {
      this.view?.hide();
      for (const text of this.written.keys()) text.setVisible(false);
      return;
    }
    const frac = this.host.stepFraction();
    const open = ease(openShare(refit, tuning.refit, frac));
    const slide = ease(slideShare(refit, tuning.refit, frac));
    const stats = (fitted: Fitted) => mechStats(fitted.build, this.content, tuning, fitted.offline);
    const bars = budgetBars(stats(model.before), model.after ? stats(model.after) : null);
    this.view.draw({ model, bars, open, slide }, tuning, this.content);
    this.writeAll(model, bars, open);
  }

  /** Sets out every word on the screen. */
  private writeAll(model: RefitModel, bars: readonly BarView[], alpha: number): void {
    const texts = this.texts;
    if (!texts) return;
    const look = tuning.refit;
    const { view } = tuning;
    const top = headingPoint(look, view);
    const wrap = headingWidth(look);
    const { heading, description, numbers } = texts;
    this.write(
      heading,
      partHeading(model.part, model.partOffline),
      look.headingSize,
      look.textColor,
    );
    heading.setPosition(top.x, top.y);
    this.write(description, model.part.description, look.fontSize, look.textColor, wrap);
    description.setPosition(top.x, top.y + look.headingSize * 1.6);
    this.write(numbers, partNumbers(model.part), look.fontSize, look.mutedColor, wrap);
    numbers.setPosition(top.x, description.y + description.height + look.fontSize * 0.4);

    // Once fitted, the boxes show the mech after the fit.
    const shown = model.fitting && model.after ? model.after : model.before;
    SLOT_NAMES.forEach((slot, i) => {
      const text = texts.slots[i];
      if (!text) return;
      const refusal = model.refusals[slot];
      const colour = refusal === null ? look.textColor : look.mutedColor;
      this.write(text, slotText(slot, shown, refusal, this.content), look.fontSize, colour);
      const box = slotBox(slot, look, view);
      text.setPosition(box.x + look.fontSize * 0.6, box.y + (box.height - text.height) / 2);
    });

    bars.forEach((bar, i) => {
      const box = barBox(i, look, view);
      const middle = box.y + box.height / 2;
      const gap = look.fontSize;
      const label = texts.barLabels[i];
      const figures = texts.barNumbers[i];
      if (!label || !figures) return;
      this.write(label, bar.label, look.fontSize, look.textColor);
      label.setPosition(box.x - gap, middle);
      this.write(figures, bar.text, look.fontSize, bar.over ? look.overColor : look.textColor);
      figures.setPosition(box.x + box.width + gap, middle);
    });

    this.write(texts.keys, KEYS, look.fontSize, look.mutedColor);
    texts.keys.setPosition(view.width / 2, view.height - look.fontSize);
    for (const text of this.written.keys()) text.setAlpha(alpha).setVisible(true);
  }

  /** Sets a text's words, size and colour, unless it already has them. */
  private write(
    text: Phaser.GameObjects.Text,
    words: string,
    size: number,
    colour: string,
    wrap?: number,
  ): void {
    const key = JSON.stringify([words, size, colour, wrap]);
    if (this.written.get(text) === key) return;
    this.written.set(text, key);
    text
      .setFontSize(size)
      .setColor(colour)
      .setWordWrapWidth(wrap ?? null)
      .setText(words);
  }

  /** A click on a slot's box picks it, while the screen is still choosing. */
  private click(pointer: Phaser.Input.Pointer): void {
    const refit = this.host.world()?.refit;
    if (!refit || refit.ending) return;
    const slot = slotAt({ x: pointer.x, y: pointer.y }, SLOT_NAMES, tuning.refit, tuning.view);
    if (slot) this.host.pick(slot);
  }
}
