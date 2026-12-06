import Phaser from 'phaser';
import { tuning } from '../config/tuning';

const RENDERER_NAMES: Record<number, string> = {
  [Phaser.CANVAS]: 'Canvas',
  [Phaser.WEBGL]: 'WebGL',
};

/**
 * Phase 0's only scene: an empty view with a debug readout of the run seed,
 * the frame rate and the renderer Phaser chose.
 */
export class BootScene extends Phaser.Scene {
  private readonly seed: number;
  private readout!: Phaser.GameObjects.Text;
  private shownFps = -1;

  constructor(seed: number) {
    super('Boot');
    this.seed = seed;
  }

  create(): void {
    const { margin, fontSizePx, color } = tuning.debugText;
    this.readout = this.add.text(margin, margin, '', {
      fontFamily: 'monospace',
      fontSize: fontSizePx,
      color,
    });
  }

  update(): void {
    // actualFps is a moving average that Phaser refreshes once a second, so
    // the text is only redrawn when the rounded value changes.
    const fps = Math.round(this.game.loop.actualFps);
    if (fps === this.shownFps) return;
    this.shownFps = fps;

    const renderer = RENDERER_NAMES[this.game.renderer.type] ?? 'unknown';
    this.readout.setText([`seed ${this.seed}`, `${fps} fps`, renderer]);
  }
}
