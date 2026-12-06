import Phaser from 'phaser';
import { tuning } from '../config/tuning';
import type { Content } from '../data/content';
import { STEP_MS } from '../sim/time';
import { createWorld, rebuildArena, step, type World } from '../sim/world';
import { FixedStepClock } from './fixedStep';
import { drawRoom } from './roomView';

/**
 * The one scene of Phase 1. It owns the simulation world, steps it at a
 * fixed 60 Hz from the time between drawn frames, and draws it.
 */
export class GameScene extends Phaser.Scene {
  private readonly seed: number;
  private readonly content: Content;
  private readonly clock = new FixedStepClock(STEP_MS);
  private world?: World;
  private roomGraphics?: Phaser.GameObjects.Graphics;
  /** True while the window is in the background: the game waits for you. */
  private paused = false;

  constructor(seed: number, content: Content) {
    super('Game');
    this.seed = seed;
    this.content = content;
  }

  create(): void {
    this.world = createWorld({ seed: this.seed, tuning, content: this.content });
    this.roomGraphics = this.add.graphics();
    this.redrawRoom();
    this.pauseInBackground();
  }

  update(): void {
    if (!this.world || this.paused) return;
    // rawDelta is the real time since the last frame. Phaser's own delta is
    // averaged and clamped, which would blur the fixed step's timing.
    const steps = this.clock.advance(this.game.loop.rawDelta, tuning.loop);
    for (let i = 0; i < steps; i++) step(this.world);
  }

  /** Rebuilds and redraws the room from the live tuning and content. */
  redrawRoom(): void {
    if (!this.world || !this.roomGraphics) return;
    rebuildArena(this.world);
    const { arena } = this.world;
    drawRoom(this.roomGraphics, arena, tuning.room);

    const camera = this.cameras.main;
    camera.setBackgroundColor(tuning.view.background);
    camera.setBounds(0, 0, arena.width, arena.height);
    camera.centerOn(arena.width / 2, arena.height / 2);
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
}
