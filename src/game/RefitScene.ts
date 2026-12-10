import Phaser from 'phaser';
import { tuning } from '../config/tuning';
import type { Content } from '../data/content';
import { fitRefusal, SLOT_NAMES, type FitRefusal, type SlotName } from '../sim/build';
import { salvageById } from '../sim/salvage';
import type { World } from '../sim/world';
import { toColor } from './color';

/** Each slot's name on the screen. */
const SLOT_LABEL: Readonly<Record<SlotName, string>> = {
  core: 'core',
  legs: 'legs',
  leftArm: 'left arm',
  rightArm: 'right arm',
  head: 'head',
  back: 'back',
};

/** Why a part cannot go in a slot, in a few words. */
const REFUSAL: Readonly<Record<FitRefusal, string>> = {
  kind: 'not this slot',
  required: 'not this slot',
  power: 'needs more power',
};

/** One line of the screen: its text and whether it is shown muted. */
interface Line {
  readonly text: string;
  readonly muted: boolean;
}

/**
 * The refit screen, for now a plain list (plan, Phase 2, task 8) until the
 * schematic replaces it in task 9. While the refit is open it dims the game
 * and lists the part on the floor and the six slots: what each holds, and
 * whether the part fits there or why not. Keys 1 to 6 fit it, Esc leaves.
 * It uses the browser's monospace font.
 */
export class RefitScene extends Phaser.Scene {
  private readonly world: () => World | undefined;
  private readonly content: Content;
  private dim?: Phaser.GameObjects.Graphics;
  private texts: Phaser.GameObjects.Text[] = [];
  /** What the lines last showed, so the text is only drawn again when it changes. */
  private shown = '';

  constructor(world: () => World | undefined, content: Content) {
    super({ key: 'Refit', active: true });
    this.world = world;
    this.content = content;
  }

  create(): void {
    this.dim = this.add.graphics();
    // A heading, a line per slot and a line of keys.
    this.texts = Array.from({ length: SLOT_NAMES.length + 2 }, () =>
      this.add.text(0, 0, '', { fontFamily: 'monospace' }),
    );
  }

  update(): void {
    const world = this.world();
    const lines = world ? this.linesFor(world) : null;
    const visible = lines !== null;
    this.dim?.setVisible(visible);
    for (const text of this.texts) text.setVisible(visible);
    if (!lines || !this.dim) return;

    const look = tuning.refit;
    const { width, height } = tuning.view;
    this.dim.clear();
    this.dim.fillStyle(toColor(tuning.view.background), look.dimAlpha);
    this.dim.fillRect(0, 0, width, height);

    const key = JSON.stringify([lines, look.fontSize, look.textColor, look.mutedColor]);
    if (key === this.shown) return;
    this.shown = key;
    const lineHeight = look.fontSize * 1.6;
    const top = height / 2 - (lines.length * lineHeight) / 2;
    lines.forEach((line, i) => {
      const text = this.texts[i];
      if (!text) return;
      text
        .setText(line.text)
        .setFontSize(look.fontSize)
        .setColor(line.muted ? look.mutedColor : look.textColor)
        .setPosition(width / 2 - look.fontSize * 14, top + i * lineHeight);
    });
  }

  /** The screen's lines while the refit is open, or null while it is not. */
  private linesFor(world: World): Line[] | null {
    if (!world.refit) return null;
    const item = salvageById(world.floor, world.refit.salvageId);
    const part = item && this.content.parts.get(item.partId);
    if (!item || !part) return null;
    const { build } = world.player;
    const name = (id: string | null): string =>
      id === null ? 'empty' : (this.content.parts.get(id)?.name ?? id);
    const heading = `Refit: ${part.name} (${part.slot})${item.offline ? ', offline' : ''}`;
    const slots = SLOT_NAMES.map((slot, i): Line => {
      const refusal = fitRefusal(build, slot, item.partId, this.content);
      const status = refusal === null ? 'fits' : REFUSAL[refusal];
      const text = `${i + 1}  ${SLOT_LABEL[slot].padEnd(10)}${name(build[slot]).padEnd(20)}${status}`;
      return { text, muted: refusal !== null };
    });
    return [
      { text: heading, muted: false },
      ...slots,
      { text: '1-6 fit it there    Esc leave it', muted: true },
    ];
  }
}
