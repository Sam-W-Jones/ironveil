import type Phaser from 'phaser';
import type { Tuning } from '../config/tuning';
import { toColor } from './color';
import { LAYER } from './layers';

/** Shows where a controller aims, as the pointer does for a mouse: four short strokes round a gap. */
export class ReticleView {
  private readonly mark: Phaser.GameObjects.Graphics;
  private size = -1;

  constructor(scene: Phaser.Scene) {
    // Under the bullets, which nothing but the hitbox may cover.
    this.mark = scene.add.graphics().setDepth(LAYER.floorMarks).setVisible(false);
  }

  /** `at` is where the aim lies in the room, or null to hide the mark. */
  draw(at: { readonly x: number; readonly y: number } | null, { pad, hitbox }: Tuning): void {
    this.mark.setVisible(at !== null && pad.reticleSize > 0);
    if (!at) return;
    if (this.size !== pad.reticleSize) {
      this.size = pad.reticleSize;
      this.mark.clear().lineStyle(1.25, toColor(hitbox.color), 0.8);
      for (const [x, y] of [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ] as const) {
        const { size } = this;
        this.mark.lineBetween(x * size * 0.45, y * size * 0.45, x * size, y * size);
      }
    }
    this.mark.setPosition(at.x, at.y);
  }
}
