import type { Frame } from '../stage/picture';

/** The page's layers, from the bottom: the 3D canvas, Phaser's canvas and the refit bay's words. */
export interface Layers {
  /** Holds the others, and is as large as the game may be. */
  readonly screen: HTMLElement;
  readonly stage: HTMLElement;
  readonly game: HTMLElement;
  readonly bay: HTMLElement;
}

/** Where `canvas` lies in `screen`. */
export function frameOf(canvas: HTMLElement, screen: HTMLElement): Frame {
  const at = canvas.getBoundingClientRect();
  const from = screen.getBoundingClientRect();
  return {
    left: at.left - from.left,
    top: at.top - from.top,
    width: at.width,
    height: at.height,
  };
}

/** Writes an opacity to the page only when it changes, since each write costs a restyle. */
export function fade(layer: HTMLElement, opacity: number): void {
  const text = opacity >= 1 ? '' : opacity.toFixed(3);
  if (layer.style.opacity !== text) layer.style.opacity = text;
}
