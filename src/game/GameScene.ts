import Phaser from 'phaser';
import { tuning } from '../config/tuning';
import type { Content } from '../data/content';
import type { Build, SlotName } from '../sim/build';
import { isDown } from '../sim/armour';
import { chargeShares } from '../sim/weapon';
import { isInvulnerable, type PlayerInput } from '../sim/player';
import { STEP_MS } from '../sim/time';
import { createWorld, rebuildArena, statsOf, step, type World } from '../sim/world';
import { AbilityView } from './abilityView';
import { BulletView } from './bulletView';
import { easeToward, leanTarget } from './cameraLean';
import { Controls, type Vec } from './controls';
import { EnemyView } from './enemyView';
import { FixedStepClock } from './fixedStep';
import { LAYER } from './layers';
import { flashStrength } from './effects';
import { MechView } from './mechView';
import { ease, openShare } from './refitLayout';
import { SalvageView } from './salvageView';
import { drawRoom } from './roomView';
import { testStateOf, type TestState } from './testHook';

/**
 * The one scene of Phase 1. It owns the simulation world, steps it at a
 * fixed 60 Hz from the time between drawn frames, and draws it.
 */
export class GameScene extends Phaser.Scene {
  private readonly seed: number;
  private readonly content: Content;
  /** Stress mode's bullet count, from the URL; 0 is off. */
  private readonly stress: number;
  private readonly clock = new FixedStepClock(STEP_MS);
  private world?: World;
  private controls?: Controls;
  private roomGraphics?: Phaser.GameObjects.Graphics;
  private mech?: MechView;
  private playerShots?: BulletView;
  private enemyShots?: BulletView;
  private enemyView?: EnemyView;
  private abilityView?: AbilityView;
  private salvageView?: SalvageView;
  /** The camera's current lean away from the mech, eased toward the pointer. */
  private lean: Vec = { x: 0, y: 0 };
  /** Reused for the aim point, so aiming makes no garbage each frame. */
  private readonly aimPoint = new Phaser.Math.Vector2();
  /** True while the window is in the background: the game waits for you. */
  private paused = false;

  /** The build to start with, from ?build=; undefined starts with the default. */
  private readonly build: Build | undefined;

  constructor(seed: number, content: Content, stress = 0, build?: Build) {
    super('Game');
    this.seed = seed;
    this.content = content;
    this.stress = stress;
    this.build = build;
  }

  create(): void {
    this.world = createWorld({
      seed: this.seed,
      tuning,
      content: this.content,
      stress: this.stress,
      build: this.build,
    });
    this.controls = new Controls(this.game.canvas.parentElement ?? this.game.canvas);
    this.roomGraphics = this.add.graphics().setDepth(LAYER.room);
    this.enemyView = new EnemyView(this);
    this.abilityView = new AbilityView(this);
    this.salvageView = new SalvageView(this);
    this.mech = new MechView(this);
    this.playerShots = new BulletView(this, 'player-bullet', LAYER.playerBullets);
    this.enemyShots = new BulletView(this, 'enemy-bullet', LAYER.enemyBullets);
    this.applyTuning();
    this.draw(0, null);
    this.pauseInBackground();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.controls?.destroy());
  }

  update(): void {
    if (!this.world || !this.controls || this.paused) return;
    // rawDelta is the real time since the last frame. Phaser's own delta is
    // averaged and clamped, which would blur the fixed step's timing.
    const frameMs = this.game.loop.rawDelta;
    const pointer = this.controls.pointerInView(this.scale);
    const move = this.controls.move();
    const input: PlayerInput = {
      moveX: move.x,
      moveY: move.y,
      // The camera as it was last drawn, so the aim is the point you see
      // under the pointer.
      aimAt: pointer && this.cameras.main.getWorldPoint(pointer.x, pointer.y, this.aimPoint),
      dash: false,
      fire: this.controls.holdingFire(),
      ability: false,
      interact: false,
      pickSlot: null,
      confirm: false,
      leave: false,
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

  /** The world, for the HUD and the debug panel. Undefined until the scene has started. */
  currentWorld(): World | undefined {
    return this.world;
  }

  /** How far the present is between the world's last two steps, from 0 to 1: for the refit screen. */
  stepFraction(): number {
    return this.clock.alpha;
  }

  /** Picks a slot on the refit screen, as its number key would: for a click on its box. */
  pickSlot(slot: SlotName): void {
    this.controls?.pickSlot(slot);
  }

  /** Rebuilds the room and redraws everything from the live tuning and content. */
  applyTuning(): void {
    if (!this.world || !this.roomGraphics || !this.mech) return;
    rebuildArena(this.world);
    const { arena } = this.world;
    drawRoom(this.roomGraphics, arena, tuning.room);
    const { build, armour } = this.world.player;
    this.mech.bake(tuning, build, this.content, armour.offline);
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

    const camera = this.cameras.main;
    camera.setBackgroundColor(tuning.view.background);
    camera.setBounds(0, 0, arena.width, arena.height);
  }

  /**
   * What the browser tests read through window.ironveil (see testHook.ts),
   * but the sound and renderer, which main.ts adds.
   */
  testState(): Omit<TestState, 'sound' | 'renderer'> | null {
    if (!this.world) return null;
    const { scrollX, scrollY, width, height, zoom } = this.cameras.main;
    const bursts = (this.enemyView?.showing() ?? []).map(({ x, y, radius }) => ({ x, y, radius }));
    return testStateOf(this.world, { scrollX, scrollY, width, height, zoom }, bursts);
  }

  /**
   * Places the mechs and the bullets between their last two steps, by how far
   * the present is between them, and points the camera at the mech with its
   * lean.
   */
  private draw(frameMs: number, pointer: Vec | null): void {
    if (!this.world || !this.mech) return;
    const { player } = this.world;
    // While the refit screen is open nothing moves, so everything is drawn
    // where its last step left it.
    const alpha = this.world.refit ? 1 : this.clock.alpha;
    const x = player.prevX + (player.x - player.prevX) * alpha;
    const y = player.prevY + (player.y - player.prevY) * alpha;
    // A dash or a hit fades the mech. The debug toggle protects it too, but
    // fading it all the while would hide how it really looks.
    const stats = statsOf(this.world);
    const faded = isInvulnerable(player, stats) ? tuning.mech.invulnerableAlpha : 1;
    const flash = flashStrength(player.armour.sinceHit, tuning.mech.hitFlashMs);
    // A refit, or a room reset to another build, changes the arms.
    this.mech.follow(tuning, player.build, this.content, player.armour.offline);
    // A mech that is down vanishes until the room resets.
    this.mech.place(x, y, player.aim, faded, flash, !isDown(player.armour));
    this.mech.drawCharge(chargeShares(player.weapon, stats.guns), tuning);
    const { enemies, tick } = this.world;
    this.enemyView?.draw(enemies, alpha, tick, tuning.husk, tuning.enemies);
    this.abilityView?.draw(this.world, stats, tuning, x, y, alpha);
    this.salvageView?.draw(this.world.floor, player, this.content, tuning);
    const fade = tuning.bullets.rangeFadePx;
    this.playerShots?.draw(this.world.playerBullets, alpha, fade);
    this.enemyShots?.draw(this.world.enemyBullets, alpha, fade);

    // The refit screen zooms in on the mech, which it draws large in the
    // middle of the view, so the view stops leaning while it is open.
    const { refit } = this.world;
    const open = refit ? ease(openShare(refit, tuning.refit, this.clock.alpha)) : 0;
    const look = tuning.camera;
    const target = leanTarget(refit ? null : pointer, tuning.view, look);
    this.lean = easeToward(this.lean, target, frameMs, look.leanSmoothMs);
    const camera = this.cameras.main;
    camera.setZoom(1 + (tuning.refit.zoom - 1) * open);
    camera.centerOn(x + this.lean.x, y + this.lean.y);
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
