import Phaser from 'phaser';
import { tuning } from '../config/tuning';
import type { PadTarget } from '../input/gamepad';
import type { Device } from '../input/names';
import type { Arena } from '../sim/arena';
import { isDown } from '../sim/armour';
import { isPhantom } from '../sim/bullets';
import { hasOwnLook } from '../sim/gear';
import { NO_INPUT, type PlayerInput } from '../sim/player';
import { STEP_MS } from '../sim/time';
import type { Enemy } from '../sim/enemies';
import { rebuildArena, statsOf, step, type World } from '../sim/world';
import { AbilityView } from './abilityView';
import { BulletView } from './bulletView';
import { BossGlance } from './bossGlance';
import { easeToward, leanTarget } from './cameraLean';
import type { Beat } from './cutscenes';
import { slamAge } from '../sim/doors';
import { shakeOf, slamShake } from './cameraShake';
import { Controls, type ControlsPage, type Vec } from './controls';
import { FixedStepClock } from './fixedStep';
import { GearView } from './gearView';
import { GrazeView } from './grazeView';
import { HitboxView } from './hitboxView';
import { ReticleView } from './reticleView';
import { LAYER } from './layers';
import { phantomStrength } from './phantomLook';
import type { StageView } from '../stage/space';
import { aimOverlay, overlayScale, viewOf } from './overlay';
import type { Pictures } from './pictures';
import { testStateOf, type AddedByMain, type TestState } from './testHook';

/** What the scene tells the rest of the game. */
export interface SceneNews {
  /** Before each frame, held or not, while the window is in front. It may hold the world, or let it go. */
  before(world: World | undefined, beat: Beat): void;
  /** After every step of the world. */
  stepped(): void;
  /** The codex's key was pressed. */
  codex(): void;
  /** Esc, or a controller's menu button, was pressed in play. */
  pause(): void;
  /** The pictures and the controls are there: it is about to draw for the first time. */
  ready(): void;
}

/** An enemy as a controller's aim sees it. */
const targetOf = ({ x, y, def }: Enemy): PadTarget => ({ x, y, radius: def.radius });

/**
 * The scene that plays the world it was last given, or shows nothing of its
 * own before it is given one. It steps it at a fixed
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
  private reticle?: ReticleView;
  private playerShots?: BulletView;
  private enemyShots?: BulletView;
  private phantoms?: BulletView;
  private abilityView?: AbilityView;
  private gearView?: GearView;
  private grazeView?: GrazeView;
  /** How many of the canvas's pixels each of the view's 960 by 540 has. */
  private pixels = 1;
  /** The camera's current lean away from the mech, eased toward the pointer. */
  private lean: Vec = { x: 0, y: 0 };
  private readonly glance = new BossGlance();
  /** Reused for the aim point, so aiming makes no garbage each frame. */
  private readonly aimPoint = new Phaser.Math.Vector2();
  /** True while the window is in the background: the game waits for you. */
  private paused = false;
  /** The screens the world stands still under. */
  private readonly holds = new Set<object>();

  /** The room the camera's bounds were last set for. */
  private arena: Arena | null = null;

  /** `makePictures` makes the 3D picture, once there is something to ask of its bay. */
  constructor(
    private readonly makePictures: (controls: Controls) => Pictures,
    private readonly page: Omit<ControlsPage, 'gameArea'>,
    private readonly news: SceneNews,
  ) {
    super('Game');
  }

  create(): void {
    const gameArea = this.game.canvas.parentElement ?? this.game.canvas;
    this.controls = new Controls({ ...this.page, gameArea }, tuning.pad);
    this.controls.rest(this.holds.size > 0);
    this.pictures = this.makePictures(this.controls);
    this.abilityView = new AbilityView(this);
    this.gearView = new GearView(this);
    this.grazeView = new GrazeView(this);
    this.hitbox = new HitboxView(this);
    this.reticle = new ReticleView(this);
    this.playerShots = new BulletView(this, 'player-bullet', LAYER.playerBullets, (bullets, i) =>
      hasOwnLook(bullets, i) ? 0 : 1,
    );
    const { enemyBullets } = LAYER;
    // Under the real ones, so no phantom ever covers a bullet that hurts.
    this.phantoms = new BulletView(this, 'phantom-bullet', enemyBullets, (bullets, i) => {
      if (!isPhantom(bullets, i)) return 0;
      return phantomStrength(bullets.phantom[i], this.plainPhantoms(), tuning.phantoms);
    });
    this.enemyShots = new BulletView(this, 'enemy-bullet', enemyBullets, (bullets, i) =>
      isPhantom(bullets, i) ? 0 : 1,
    );
    this.sizeCanvas();
    this.applyTuning();
    this.news.ready();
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
    if (!this.controls || this.paused) return;
    // rawDelta is the real time since the last frame. Phaser's own delta is
    // averaged and clamped, which would blur the fixed step's timing.
    const frameMs = this.game.loop.rawDelta;
    const { controls } = this;
    controls.poll(frameMs, !!this.world?.refit);
    const { dataset } = document.body;
    if (dataset.device !== controls.device) dataset.device = controls.device;
    // A controller works the screens as it is read, so it may just have closed one or begun a run.
    const { world } = this;
    const beat = { ms: frameMs, alpha: this.clock.alpha, padPressed: controls.padPressed() };
    this.news.before(world, beat);
    if (!world || this.holds.size > 0) {
      this.draw(frameMs, null);
      return;
    }
    const byPad = controls.device === 'pad';
    const pointer = byPad ? null : this.pointer();
    // A stick gives a direction and no spot to aim at, so the point moves with the mech.
    const stickAim = () =>
      byPad ? controls.aimFrom(world.player, world.enemies.map(targetOf)) : null;
    let padAim = stickAim();
    const move = controls.move();
    const input: PlayerInput = {
      ...NO_INPUT,
      moveX: move.x,
      moveY: move.y,
      // The camera as it was last drawn, so the aim is the point you see
      // under the pointer.
      aimAt: pointer
        ? this.cameras.main.getWorldPoint(
            pointer.x * this.pixels,
            pointer.y * this.pixels,
            this.aimPoint,
          )
        : padAim,
      fire: controls.holdingFire(),
      dashHeld: controls.holdingDash(),
    };
    const steps = this.clock.advance(frameMs, tuning.loop);
    if (steps > 0) {
      // A press of the dash, Q or a refit key, or a click, goes to the first
      // step only. In a frame with no step, it waits in the controls for the
      // next one.
      const dash = controls.take('dash');
      const fire = controls.takeFire();
      const ability = controls.take('ability');
      step(world, { ...input, dash, fire, ability, ...controls.takeRefit() });
      this.news.stepped();
      for (let i = 1; i < steps; i++) {
        padAim = stickAim();
        step(world, byPad ? { ...input, aimAt: padAim } : input);
        this.news.stepped();
      }
    }
    this.reticle?.draw(world.refit || isDown(world.player.armour) ? null : padAim, tuning);
    this.draw(frameMs, byPad ? this.padLean() : pointer);
    const pause = controls.take('pause');
    // In the refit bay, Esc leaves the bay.
    if (pause && !world.refit) this.news.pause();
    else if (controls.take('codex')) this.news.codex();
  }

  /**
   * Plays `world` from the next frame on, in place of the one before.
   * Whatever the debug panel had switched on stays on.
   */
  play(world: World): void {
    if (this.world) world.invulnerable = this.world.invulnerable;
    this.world = world;
    this.lean = { x: 0, y: 0 };
    this.glance.reset();
    this.clock.reset();
    this.controls?.forget();
  }

  /**
   * Holds the world still for `screen`, one that lies over the game, or lets
   * it go. It moves again once no screen holds it. Meanwhile no key reaches it.
   */
  hold(screen: object, on: boolean): void {
    if (on) this.holds.add(screen);
    else this.holds.delete(screen);
    this.controls?.rest(this.holds.size > 0);
  }

  /** Whether anything holds the world still. */
  get held(): boolean {
    return this.holds.size > 0;
  }

  /** The world, for the HUD and the debug panel. Undefined until it is given one. */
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

  /** Where a pointer would be that leans the view as far as the right stick is pushed. */
  private padLean(): Vec {
    const { x, y } = this.controls?.push() ?? { x: 0, y: 0 };
    const { width, height } = tuning.view;
    return { x: (width * (1 + x)) / 2, y: (height * (1 + y)) / 2 };
  }

  /** What the player holds, for the prompts. */
  device(): Device {
    return this.controls?.device ?? 'keys';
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

  /** Whether phantoms are told apart for you: Second sight does it, and so does a setting. */
  private plainPhantoms(): boolean {
    const sees = this.world !== undefined && statsOf(this.world).sight !== null;
    return sees || tuning.phantoms.plain > 0;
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
    if (this.world) rebuildArena(this.world);
    this.pictures?.rebuild();
    this.hitbox?.bake(tuning);
    const shots = tuning.bullets;
    this.playerShots?.bake({
      color: shots.playerColor,
      glowSize: shots.playerGlowSize,
      glowAlpha: shots.playerGlowAlpha,
    });
    const theirs = {
      color: shots.enemyColor,
      glowSize: shots.enemyGlowSize,
      glowAlpha: shots.enemyGlowAlpha,
    };
    this.enemyShots?.bake(theirs);
    const { holeColor, hole } = tuning.phantoms;
    this.phantoms?.bake({ ...theirs, hole: { color: holeColor, share: hole } });
    if (this.paused) this.draw(0, null);
  }

  /**
   * What the browser tests read through window.ironveil (see testHook.ts),
   * but what main.ts adds.
   */
  testState(): Omit<TestState, AddedByMain> | null {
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
    if (!pictures) return;
    if (!world) {
      pictures.drawAlone(frameMs);
      return;
    }
    if (pictures.pace(frameMs)) this.sizeCanvas();
    const { player, refit, arena, run } = world;
    const camera = this.cameras.main;
    if (this.arena !== arena) {
      this.arena = arena;
      camera.setBounds(0, 0, arena.width, arena.height);
    }
    // The bullets go dark with the room between two rooms. The HUD stays.
    camera.setAlpha(1 - pictures.darkOf(world, this.clock.alpha));
    // While the refit bay is open nothing moves, so everything is drawn
    // where its last step left it.
    const alpha = refit ? 1 : this.clock.alpha;
    const x = player.prevX + (player.x - player.prevX) * alpha;
    const y = player.prevY + (player.y - player.prevY) * alpha;
    // A mech that is down is gone until the room resets.
    this.hitbox?.place(x, y, !isDown(player.armour));
    this.abilityView?.draw(world, statsOf(world), tuning, x, y, alpha);
    this.gearView?.draw(world, statsOf(world), tuning, alpha);
    this.grazeView?.draw(world, tuning, x, y, alpha);
    const { rangeFadePx, lifeFadeMs } = tuning.bullets;
    const fade = [rangeFadePx, lifeFadeMs / STEP_MS] as const;
    this.playerShots?.draw(world.playerBullets, alpha, ...fade);
    this.phantoms?.draw(world.enemyBullets, alpha, ...fade);
    this.enemyShots?.draw(world.enemyBullets, alpha, ...fade);

    // The view moves in on the mech as the bay opens, and stops leaning.
    const look = tuning.camera;
    const target = leanTarget(refit ? null : pointer, tuning.view, look);
    const moved = this.holds.size === 0 ? frameMs : 0;
    if (moved > 0) this.lean = easeToward(this.lean, target, moved, look.leanSmoothMs);
    const zoom = pictures.zoomOf(world, this.clock.alpha);
    const hit = shakeOf(player.armour.sinceHit, world.tick, look);
    const slam = slamShake(
      run ? slamAge(run, tuning.run) : null,
      world.tick,
      look,
      tuning.fixtures,
    );
    const shake = { x: hit.x + slam.x, y: hit.y + slam.y };
    const middle = { x: x + this.lean.x, y: y + this.lean.y };
    const glance = this.glance.look(world, { x, y }, middle, moved, tuning);
    const middleX = middle.x + glance.x + shake.x;
    const middleY = middle.y + glance.y + shake.y;
    aimOverlay(camera, middleX, middleY, zoom, this.pixels);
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
