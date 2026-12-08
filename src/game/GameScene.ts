import Phaser from 'phaser';
import { tuning } from '../config/tuning';
import type { Content } from '../data/content';
import type { BulletStore } from '../sim/bullets';
import type { Build } from '../sim/build';
import { isDown, pipsLeft } from '../sim/armour';
import { dashCharge, dashShare } from '../sim/dash';
import { isActive } from '../sim/enemies';
import { isOverheated } from '../sim/heat';
import { isInvulnerable, type PlayerInput } from '../sim/player';
import { STEP_MS } from '../sim/time';
import {
  createWorld,
  isPlayerInvulnerable,
  rebuildArena,
  statsOf,
  step,
  type World,
} from '../sim/world';
import { BulletView } from './bulletView';
import { easeToward, leanTarget } from './cameraLean';
import { Controls, type Vec } from './controls';
import { EnemyView } from './enemyView';
import { FixedStepClock } from './fixedStep';
import { LAYER } from './layers';
import { flashStrength } from './effects';
import { drawHitbox, drawMech, drawMechFlash } from './mechView';
import { drawRoom } from './roomView';
import type { BulletState, TestState } from './testHook';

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
  private mech?: Phaser.GameObjects.Graphics;
  /** Laid over the mech after a hit, fading out. */
  private mechFlash?: Phaser.GameObjects.Graphics;
  private hitbox?: Phaser.GameObjects.Graphics;
  private playerShots?: BulletView;
  private enemyShots?: BulletView;
  private enemyView?: EnemyView;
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
    this.mech = this.add.graphics().setDepth(LAYER.mechs);
    this.mechFlash = this.add.graphics().setDepth(LAYER.mechs);
    this.hitbox = this.add.graphics().setDepth(LAYER.hitbox);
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
    };
    const steps = this.clock.advance(frameMs, tuning.loop);
    if (steps > 0) {
      // A dash press or a click goes to the first step only. In a frame with
      // no step, it waits in the controls for the next one.
      const dash = this.controls.takeDash();
      const fire = this.controls.takeFire();
      step(this.world, { ...input, dash, fire });
      for (let i = 1; i < steps; i++) step(this.world, input);
    }
    this.draw(frameMs, pointer);
  }

  /** The world, for the HUD and the debug panel. Undefined until the scene has started. */
  currentWorld(): World | undefined {
    return this.world;
  }

  /** Rebuilds the room and redraws everything from the live tuning and content. */
  applyTuning(): void {
    if (!this.world || !this.roomGraphics || !this.mech || !this.hitbox) return;
    rebuildArena(this.world);
    const { arena } = this.world;
    drawRoom(this.roomGraphics, arena, tuning.room);
    drawMech(this.mech, tuning.mech);
    if (this.mechFlash) drawMechFlash(this.mechFlash, tuning.mech);
    drawHitbox(this.hitbox, tuning.player.hitboxRadius, tuning.hitbox);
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
    const { tick, player, arena, enemyBullets, playerBullets, enemies } = this.world;
    const camera = this.cameras.main;
    const stats = statsOf(this.world);
    return {
      tick,
      build: { ...player.build },
      mech: structuredClone(stats),
      player: {
        x: player.x,
        y: player.y,
        prevX: player.prevX,
        prevY: player.prevY,
        aim: player.aim,
        dashing: dashShare(player.dash, stats.dash) > 0,
        invulnerable: isPlayerInvulnerable(this.world, stats),
        pips: pipsLeft(player.armour, stats.armour),
        down: isDown(player.armour),
        dashCharge: dashCharge(player.dash, stats.dash),
      },
      weapon: {
        heat: player.weapon.heat.value,
        overheated: isOverheated(player.weapon.heat),
        sinceShot: player.weapon.heat.sinceShot,
      },
      invulnerableToggle: this.world.invulnerable,
      cover: arena.cover.map((block) => ({ ...block })),
      bullets: {
        enemy: enemyBullets.count,
        player: playerBullets.count,
        stress: this.world.stress,
        firstEnemy: firstBullets(enemyBullets),
        firstPlayer: firstBullets(playerBullets),
      },
      enemies: enemies.map((enemy) => ({
        id: enemy.def.id,
        x: enemy.x,
        y: enemy.y,
        radius: enemy.def.radius,
        facing: enemy.facing,
        age: enemy.age,
        active: isActive(enemy, tuning.enemies),
        health: enemy.def.health - enemy.harm,
      })),
      bursts: (this.enemyView?.showing() ?? []).map(({ x, y, radius }) => ({ x, y, radius })),
      camera: {
        scrollX: camera.scrollX,
        scrollY: camera.scrollY,
        width: camera.width,
        height: camera.height,
      },
    };
  }

  /**
   * Places the mechs and the bullets between their last two steps, by how far
   * the present is between them, and points the camera at the mech with its
   * lean.
   */
  private draw(frameMs: number, pointer: Vec | null): void {
    if (!this.world || !this.mech || !this.hitbox) return;
    const { player } = this.world;
    const alpha = this.clock.alpha;
    const x = player.prevX + (player.x - player.prevX) * alpha;
    const y = player.prevY + (player.y - player.prevY) * alpha;
    // A dash or a hit fades the mech. The debug toggle protects it too, but
    // fading it all the while would hide how it really looks.
    const stats = statsOf(this.world);
    const faded = isInvulnerable(player, stats) ? tuning.mech.invulnerableAlpha : 1;
    // A mech that is down vanishes until the room resets.
    const shown = !isDown(player.armour);
    this.mech.setPosition(x, y).setRotation(player.aim).setAlpha(faded).setVisible(shown);
    const flash = flashStrength(player.armour.sinceHit, tuning.mech.hitFlashMs);
    this.mechFlash
      ?.setPosition(x, y)
      .setRotation(player.aim)
      .setAlpha(flash)
      .setVisible(shown && flash > 0);
    // The cockpit is the mech's centre.
    this.hitbox.setPosition(x, y).setVisible(shown);
    const { enemies, tick } = this.world;
    this.enemyView?.draw(enemies, alpha, tick, tuning.husk, tuning.enemies);
    this.playerShots?.draw(this.world.playerBullets, alpha);
    this.enemyShots?.draw(this.world.enemyBullets, alpha);

    const look = tuning.camera;
    const target = leanTarget(pointer, tuning.view, look);
    this.lean = easeToward(this.lean, target, frameMs, look.leanSmoothMs);
    this.cameras.main.centerOn(x + this.lean.x, y + this.lean.y);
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

/** Up to 32 of a store's bullets, for the test hook. */
function firstBullets(bullets: BulletStore): BulletState[] {
  return Array.from({ length: Math.min(bullets.count, 32) }, (_, i) => ({
    x: bullets.x[i],
    y: bullets.y[i],
    prevX: bullets.prevX[i],
    prevY: bullets.prevY[i],
    radius: bullets.radius[i],
  }));
}
