import type { Tuning } from '../config/tuning';

/**
 * The one rule for the words that come and go: how long a text is up, how
 * large it is drawn, and how dark its plate is. Every such text asks here, so
 * that none is short of time or too small to read at a glance.
 */

export type WordsLook = Tuning['words'];

/** The height the view is laid out for, in view pixels: the smallest screen the game is made for. */
export const VIEW_HEIGHT = 540;

/**
 * The ink of the words over the launch and the cutscenes, where no bullet flies: the menus' own, near
 * white, and the paler grey for a line under a caption. In a fight the HUD keeps its grey
 * (runHud.hereColor), so that no word is taken for the hitbox, which is white.
 */
export const SCREEN_INK = '#ecebe8';
export const SCREEN_INK_UNDER = '#cfced1';

/** How long `text` stays up, in ms: a base and a time for each letter, and never under the floor. */
export const wordMs = (text: string, look: WordsLook): number =>
  Math.max(look.floorMs, look.baseMs + look.letterMs * text.length);

/** A size asked for, in pixels on a screen 540 tall, made no smaller than the floor and as much larger as the Text setting says. */
export const wordPx = (px: number, look: WordsLook, least = look.minPx): number =>
  Math.max(least, px) * look.scale;

/** How many screen pixels a size in the view's pixels is, on a screen `height` tall. */
export const onScreen = (viewPx: number, height: number): number => (viewPx * height) / VIEW_HEIGHT;

/** The plate's colour as CSS, with its opacity. */
export function plateCss(look: WordsLook): string {
  const [r, g, b] = rgbOf(look.plateColor);
  return `rgba(${r}, ${g}, ${b}, ${look.plate})`;
}

export function rgbOf(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const lin = (v: number): number => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const luminance = (hex: string): number => {
  const [r, g, b] = rgbOf(hex);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};

/**
 * The contrast of `ink` on the plate, as the picture behind it is at its
 * brightest, white: the least it can be.
 */
export function plateContrast(ink: string, look: WordsLook): number {
  const [r, g, b] = rgbOf(look.plateColor);
  const over = (v: number): number => look.plate * v + (1 - look.plate) * 255;
  const behind = luminance(
    `#${[r, g, b].map((v) => Math.round(over(v)).toString(16).padStart(2, '0')).join('')}`,
  );
  const a = luminance(ink);
  return (Math.max(a, behind) + 0.05) / (Math.min(a, behind) + 0.05);
}
