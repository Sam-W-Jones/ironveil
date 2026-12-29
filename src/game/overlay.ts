import type Phaser from 'phaser';
import type { StageView } from '../stage/space';

/**
 * Phaser's canvas lies over the 3D stage and holds the bullets, the hitbox
 * and the HUD. The game is laid out in a view of 960 by 540, and this canvas
 * holds a whole number of its own pixels for each of the view's, so that
 * bullets and text stay as sharp as the picture under them on a large screen.
 */

/** How many canvas pixels each view pixel gets, for a view shown `shownHeight` screen pixels tall. */
export function overlayScale(shownHeight: number, viewHeight: number, most: number): number {
  const wanted = Math.ceil(shownHeight / viewHeight);
  return Math.max(1, Math.min(most, Number.isFinite(wanted) ? wanted : 1));
}

/** Points a camera at (x, y) in the room, `zoom` times closer than play. */
export function aimOverlay(
  camera: Phaser.Cameras.Scene2D.Camera,
  x: number,
  y: number,
  zoom: number,
  scale: number,
): void {
  camera.setZoom(zoom * scale);
  camera.centerOn(x, y);
}

/**
 * The part of the room a camera shows, in the view's pixels. Phaser keeps
 * the view inside the room, so this can differ from where it was aimed.
 */
export function viewOf(camera: Phaser.Cameras.Scene2D.Camera, scale: number): StageView {
  return {
    x: camera.scrollX + camera.width / 2,
    y: camera.scrollY + camera.height / 2,
    width: camera.width / scale,
    height: camera.height / scale,
    zoom: camera.zoom / scale,
  };
}

/** Makes a scene that draws in the view's pixels, such as the HUD, fill the canvas. */
export function fitScreen(camera: Phaser.Cameras.Scene2D.Camera, scale: number): void {
  camera.setOrigin(0, 0).setZoom(scale);
}
