import Phaser from 'phaser';
import { tuning } from '../config/tuning';
import type { Content } from '../data/content';
import type { Arena } from '../sim/arena';
import { isDown } from '../sim/armour';
import { NO_INPUT, type PlayerInput } from '../sim/player';
import { darkness } from '../sim/runState';
import { STEP_MS } from '../sim/time';
import {
  createWorld,
  rebuildArena,
  statsOf,
  step,
  type World,
  type WorldOptions,
} from '../sim/world';
import { AbilityView } from './abilityView';
import { BulletView } from './bulletView';
import { easeToward, leanTarget } from './cameraLean';
import { Controls, type Vec } from './controls';
import { FixedStepClock } from './fixedStep';
import { HitboxView } from './hitboxView';
import { LAYER } from './layers';
import type { StageView } from '../stage/space';
import { aimOverlay, overlayScale, viewOf } from './overlay';
import type { Pictures } from './pictures';
import { testStateOf, type TestState } from './testHook';

/** What a world starts from, besides its content: see createWorld. */
export type Start = Pick<WorldOptions, 'seed' | 'mode' | 'stress' | 'build'>;

/**
 * The scene that plays. It owns the simulation world, steps it at a fixed
 * 60 Hz from the time between drawn frames, and draws the bullets and the
 * hitbox. The 3D picture under them is drawn from here too, so both show the
 * same moment.
 */
export class GameScene extends Phaser.Scene {
  private readonly clock = new FixedStepClock(STEP_MS);
  private world?: World;
  private controls?: Controls;
  private pictures?: Pictures;
  private hitbox?: HitboxView;
  private playerShots?: BulletView;
  private enemyShots?: BulletView;
  private abilityView?: AbilityView;
  /** How many of the canvas's pixels each of the view's 960 by 540 has. */
  private pixels = 1;
  /** The camera's current lean away from the mech, eased toward the pointer. */
  private lean: Vec = { x: 0, y: 0 };
  /** Reused for the aim point, so aiming makes no garbage each frame. */
  private readonly aimPoint = new Phaser.Math.Vector2();
  /** True while the window is in the background: the game waits for you. */
  private paused = false;

  /** The room the camera's bounds were last set for. */
  private arena: Arena | null = null;

  /** `makePictures` makes the 3D picture, once there is something to ask of its bay. */
  constructor(
    private readonly makePictures: (controls: Controls) => Pictures,
    private readonly content: Content,
    private readonly start: Start,
  ) {
    super('Game');
  }

  create(): void {
    this.world = createWorld({ ...this.start, tuning, content: this.content });
    this.controls = new Controls(this.game.canvas.parentElement ?? this.game.canvas);
    this.pictures = this.makePictures(this.controls);
    this.abilityView = new AbilityView(this);
    this.hitbox = new HitboxView(this);
    this.playerShots = new BulletView(this, 'player-bullet', LAYER.playerBullets);
    this.enemyShots = new BulletView(this, 'enemy-bullet', LAYER.enemyBullets);
    this.sizeCanvas();
    this.applyTuning();
    this.draw(0, null);
    this.pauseInBackground();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.resize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.resize, this);
      this.controls?.destroy();
      this.pictures?.dispose();
    });
  }

  update(): void {
    if (!this.world || !this.controls || this.paused) return;
    // rawDelta is the real time since the last frame. Phaser's own delta is
    // averaged and clamped, which would blur the fixed step's timing.
    const frameMs = this.game.loop.rawDelta;
    const pointer = this.pointer();
    const move = this.controls.move();
    const input: PlayerInput = {
      ...NO_INPUT,
      moveX: move.x,
      moveY: move.y,
      // The camera as it was last drawn, so the aim is the point you see
      // under the pointer.
      aimAt:
        pointer &&
        this.cameras.main.getWorldPoint(
          pointer.x * this.pixels,
          pointer.y * this.pixels,
          this.aimPoint,
        ),
      fire: this.controls.holdingFire(),
    };
    const steps = this.clock.advance(frameMs, tuning.loop);
    if (steps > 0) {
      // A press of the dash, Q or a refit key, or a click, goes to the first
      // step only. In a frame with no step, it waits in the controls for the
      // next one.
      const dash = this.controls.takeDash();
      const fire = this.controls.takeFire();
      const ability = this.controls.takeAbility();
      step(this.world, { ...input, dash, fire, ability, ...this.controls.takeRefit() });
      for (let i = 1; i < steps; i++) step(this.world, input);
    }
    this.draw(frameMs, pointer);
  }

  /** Begins again on `seed`, in a new world. Whatever the debug panel had switched on stays on. */
  restart(seed: number): void {
    if (!this.world) return;
    const { invulnerable } = this.world;
    this.world = createWorld({ ...this.start, seed, tuning, content: this.content, invulnerable });
    this.lean = { x: 0, y: 0 };
    this.clock.reset();
    this.controls?.forget();
  }

  /** The world, for the HUD and the debug panel. Undefined until the scene has started. */
  currentWorld(): World | undefined {
    return this.world;
  }

  /** The 3D picture, for the debug panel and the tests. Undefined until the scene has started. */
  currentPictures(): Pictures | undefined {
    return this.pictures;
  }

  /** How many of the canvas's pixels each of the view's has, for the HUD. */
  pixelsPerPoint(): number {
    return this.pixels;
  }

  /** The pointer in the view's 960 by 540, or null before it first moves. */
  private pointer(): Vec | null {
    const at = this.controls?.pointerInView(this.scale);
    return at ? { x: at.x / this.pixels, y: at.y / this.pixels } : null;
  }

  /**
   * Gives the canvas enough pixels to stay sharp at the size it is shown,
   * without changing what it shows.
   */
  private sizeCanvas(): void {
    const { width, height } = tuning.view;
    const most = this.pictures?.overlayScale ?? 1;
    const shown = this.scale.displaySize.height * (window.devicePixelRatio || 1);
    const pixels = overlayScale(shown, height, most);
    if (pixels === this.pixels) return;
    this.pixels = pixels;
    this.scale.setGameSize(width * pixels, height * pixels);
  }

  /** What the camera sees now, for the HUD. */
  view(): StageView {
    return viewOf(this.cameras.main, this.pixels);
  }

  /** Follows a change of the window's size. A game waiting in the background is drawn once more to fit it. */
  private resize(): void {
    this.sizeCanvas();
    if (this.paused) this.draw(0, null);
  }

  /** Rebuilds the room and redraws everything from the live tuning and content. */
  applyTuning(): void {
    if (!this.world) return;
    rebuildArena(this.world);
    this.pictures?.rebuild();
    this.hitbox?.bake(tuning);
    const shots = tuning.bullets;
    this.playerShots?.bake({
      color: shots.playerColor,
      glowSize: shots.playerGlowSize,
      glowAlpha: shots.playerGlowAlpha,
    });
    this.enemyShots?.bake({
      color: shots.enemyColor,
      glowSize: shots.enemyGlowSize,
      glowAlpha: shots.enemyGlowAlpha,
    });
    if (this.paused) this.draw(0, null);
  }

  /**
   * What the browser tests read through window.ironveil (see testHook.ts),
   * but the sound and renderer, which main.ts adds.
   */
  testState(): Omit<TestState, 'sound' | 'renderer'> | null {
    if (!this.world || !this.pictures) return null;
    const { x, y, width, height, zoom } = this.view();
    const camera = { scrollX: x - width / 2, scrollY: y - height / 2, width, height, zoom };
    const bursts = this.pictures.bursts().map(({ x, y, radius }) => ({ x, y, radius }));
    return { ...testStateOf(this.world, camera, bursts), picture: this.pictures.report() };
  }

  /**
   * Draws the moment between the world's last two steps, by how far the
   * present is between them, with the camera on the mech and its lean.
   */
  private draw(frameMs: number, pointer: Vec | null): void {
    const { world, pictures } = this;
    if (!world || !pictures) return;
    if (pictures.pace(frameMs)) this.sizeCanvas();
    const { player, refit, arena, run } = world;
    const camera = this.cameras.main;
    if (this.arena !== arena) {
      this.arena = arena;
      camera.setBounds(0, 0, arena.width, arena.height);
    }
    // The bullets go dark with the room between two rooms. The HUD stays.
    camera.setAlpha(run ? 1 - darkness(run, tuning.run, this.clock.alpha) : 1);
    // While the refit bay is open nothing moves, so everything is drawn
    // where its last step left it.
    const alpha = refit ? 1 : this.clock.alpha;
    const x = player.prevX + (player.x - player.prevX) * alpha;
    const y = player.prevY + (player.y - player.prevY) * alpha;
    // A mech that is down is gone until the room resets.
    this.hitbox?.place(x, y, !isDown(player.armour));
    this.abilityView?.draw(world, statsOf(world), tuning, x, y, alpha);
    const fade = tuning.bullets.rangeFadePx;
    this.playerShots?.draw(world.playerBullets, alpha, fade);
    this.enemyShots?.draw(world.enemyBullets, alpha, fade);

    // The view moves in on the mech as the bay opens, and stops leaning.
    const look = tuning.camera;
    const target = leanTarget(refit ? null : pointer, tuning.view, look);
    this.lean = easeToward(this.lean, target, frameMs, look.leanSmoothMs);
    const zoom = pictures.zoomOf(world, this.clock.alpha);
    aimOverlay(camera, x + this.lean.x, y + this.lean.y, zoom, this.pixels);
    // Phaser holds the view inside the room only as it draws, and the stage
    // under it needs to know where that will be.
    camera.preRender();
    const view = viewOf(camera, this.pixels);
    const { canvas } = this.game;
    pictures.draw(world, alpha, this.clock.alpha, view, canvas, frameMs);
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
      forgetHiddenTime();
    };
    const forgetHiddenTime = (): void => {
      this.clock.reset();
      this.pictures?.forgetFrames();
    };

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
