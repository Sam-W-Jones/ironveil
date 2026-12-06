import Phaser from 'phaser';
import { tuning } from '../config/tuning';
import type { Content } from '../data/content';
import { STEP_MS } from '../sim/time';
import { createWorld, step, type World } from '../sim/world';
import { FixedStepClock } from './fixedStep';
import { drawRoom } from './roomView';

const RENDERER_NAMES: Record<number, string> = {
  [Phaser.CANVAS]: 'Canvas',
  [Phaser.WEBGL]: 'WebGL',
};

/**
 * The one scene of Phase 1. It owns the simulation world, steps it at a
 * fixed 60 Hz from the time between drawn frames, and draws it.
 */
export class GameScene extends Phaser.Scene {
  private readonly seed: number;
  private readonly content: Content;
  private readonly clock = new FixedStepClock(STEP_MS);
  private world!: World;
  /** True while the window is in the background: the game waits for you. */
  private paused = false;
  private readout!: Phaser.GameObjects.Text;
  private shownFps = -1;

  constructor(seed: number, content: Content) {
    super('Game');
    this.seed = seed;
    this.content = content;
  }

  create(): void {
    this.world = createWorld({ seed: this.seed, tuning, content: this.content });
    const { arena } = this.world;

    drawRoom(this.add.graphics(), arena, tuning.room);
    const camera = this.cameras.main;
    camera.setBounds(0, 0, arena.width, arena.height);
    camera.centerOn(arena.width / 2, arena.height / 2);

    // Until the debug panel takes it over, this readout stays fixed to the
    // screen while the camera moves.
    const { margin, fontSizePx, color } = tuning.debugText;
    this.readout = this.add
      .text(margin, margin, '', { fontFamily: 'monospace', fontSize: fontSizePx, color })
      .setScrollFactor(0);

    this.pauseInBackground();
  }

  update(): void {
    if (!this.paused) {
      // rawDelta is the real time since the last frame. Phaser's own delta is
      // averaged and clamped, which would blur the fixed step's timing.
      const steps = this.clock.advance(this.game.loop.rawDelta, tuning.loop);
      for (let i = 0; i < steps; i++) step(this.world);
    }
    this.updateReadout();
  }

  private pauseInBackground(): void {
    // Phaser only reports focus changes, so a page that loads in a window
    // without focus would otherwise run until the next one.
    this.paused = !document.hasFocus();
    const events = this.game.events;
    const pause = (): void => {
      this.paused = true;
    };
    const resume = (): void => {
      this.paused = false;
      this.clock.reset();
    };
    const forgetHiddenTime = (): void => this.clock.reset();

    events.on(Phaser.Core.Events.BLUR, pause);
    events.on(Phaser.Core.Events.FOCUS, resume);
    events.on(Phaser.Core.Events.VISIBLE, forgetHiddenTime);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      events.off(Phaser.Core.Events.BLUR, pause);
      events.off(Phaser.Core.Events.FOCUS, resume);
      events.off(Phaser.Core.Events.VISIBLE, forgetHiddenTime);
    });
  }

  private updateReadout(): void {
    // actualFps is a moving average that Phaser refreshes once a second, so
    // the text is only redrawn when the rounded value changes.
    const fps = Math.round(this.game.loop.actualFps);
    if (fps === this.shownFps) return;
    this.shownFps = fps;

    const renderer = RENDERER_NAMES[this.game.renderer.type] ?? 'unknown';
    this.readout.setText([`seed ${this.seed}`, `${fps} fps`, renderer]);
  }
}
