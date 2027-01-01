import type Phaser from 'phaser';
import { tuning } from '../config/tuning';
import { plateCss, wordPx } from '../ui/wordsRule';

/** A size for words that come and go: no smaller than the rule's least, and larger with the Text setting. */
export const wordSize = (px: number): number => wordPx(px, tuning.words);

/** How one piece of HUD text looks and where it stands. */
export interface TextLook {
  readonly size: number;
  readonly colour: string;
  /** Where the point (x, y) is in the text, from 0 to 1 across and down. */
  readonly ox: number;
  readonly oy: number;
  readonly alpha?: number;
  /** Dark edge round the words, so that they read over the room. */
  readonly outline?: boolean;
  readonly spacing?: number;
  /** Stands on a dark plate of its own, for words over any part of the room: a number for one as thin as that. */
  readonly plate?: boolean | number;
  /** Words wrap to lines this wide. */
  readonly wrap?: number;
}

/**
 * A row of text objects that grows as needed, for words that come and go.
 * Each is touched only where something changed, and drawn again only when the
 * canvas's sharpness does.
 */
export class TextPool {
  private readonly texts: Phaser.GameObjects.Text[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly font: string,
    private pixels = 1,
  ) {}

  /** Shows text `i`, and returns it for measuring. */
  put(i: number, words: string, x: number, y: number, look: TextLook): Phaser.GameObjects.Text {
    const text = (this.texts[i] ??= this.scene.add
      .text(0, 0, '', { fontFamily: this.font })
      .setResolution(this.pixels));
    show(text, words, x, y, look);
    return text;
  }

  /** Hides every text from `i` on. */
  hideFrom(i: number): void {
    for (let n = i; n < this.texts.length; n++) this.texts[n]?.setVisible(false);
  }

  /** Draws every text again at `pixels` canvas pixels to the view's. */
  sharpen(pixels: number): void {
    this.pixels = pixels;
    for (const text of this.texts) text.setResolution(pixels).updateText();
  }
}

/** Puts words on a text object, touching it only where something changed. */
export function show(
  text: Phaser.GameObjects.Text,
  words: string,
  x: number,
  y: number,
  look: TextLook,
): void {
  text.setVisible(words !== '');
  if (words === '') return;
  const { size, colour, ox, oy, alpha = 1, spacing = 0, wrap = 0, plate = false } = look;
  // A full plate does the outline's work, and a dark edge on top of it would only blur the letters.
  const outline = look.outline === true && plate !== true;
  if (text.text !== words) text.setText(words);
  if (text.style.fontSize !== `${size}px`) text.setFontSize(size);
  if (text.style.color !== colour) text.setColor(colour);
  if (text.originX !== ox || text.originY !== oy) text.setOrigin(ox, oy);
  if (text.letterSpacing !== spacing) text.setLetterSpacing(spacing);
  const { outline: thick, outlineColor } = tuning.runHud;
  const edge = outline ? thick : 0;
  if (text.style.strokeThickness !== edge) text.setStroke(outlineColor, edge);
  const width = wrap > 0 ? wrap : 0;
  if ((text.style.wordWrapWidth ?? 0) !== width)
    text.setWordWrapWidth(width > 0 ? width : null, true);
  const solid = typeof plate === 'number' ? { ...tuning.words, plate } : tuning.words;
  const back = plate ? plateCss(solid) : '';
  if ((text.style.backgroundColor ?? '') !== back) text.setBackgroundColor(back);
  const pad = plate ? Math.round(size * 0.35) : 0;
  if (text.padding.left !== pad)
    text.setPadding(pad, Math.round(pad / 2), pad, Math.round(pad / 2));
  text.setAlpha(alpha);
  text.setPosition(x, y);
}
