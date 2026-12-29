import type Phaser from 'phaser';
import type { Tuning } from '../config/tuning';
import { toColor } from './color';
import { LAYER } from './layers';

/** The cockpit: the only part of the mech that can be hit, drawn over everything as a white dot. */
export class HitboxView {
  private readonly dot: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.dot = scene.add.graphics().setDepth(LAYER.hitbox);
  }

  /** Takes its size and colours from the tuning. */
  bake({ hitbox, player }: Tuning): void {
    const { dot } = this;
    dot.clear();
    // The outline lies outside the hitbox, so the white is exactly what can be hit.
    if (hitbox.outlineWidth > 0) {
      dot.fillStyle(toColor(hitbox.outlineColor));
      dot.fillCircle(0, 0, player.hitboxRadius + hitbox.outlineWidth);
    }
    dot.fillStyle(toColor(hitbox.color));
    dot.fillCircle(0, 0, player.hitboxRadius);
  }

  place(x: number, y: number, visible: boolean): void {
    this.dot.setPosition(x, y).setVisible(visible);
  }
}
