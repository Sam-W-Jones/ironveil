import type Phaser from 'phaser';
import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import { ARM_SIDE } from '../sim/arms';
import { partOf, type Build } from '../sim/build';
import { ARM_SLOTS, type PerArm } from '../sim/weapon';
import { toColor } from './color';
import { LAYER } from './layers';

/** An arm's barrel as drawn, from its part. */
export interface BarrelLook {
  readonly length: number;
  readonly width: number;
}

/** Each arm's barrel, or null where the arm is empty. */
export type MechArms = PerArm<BarrelLook | null>;

/** The barrels of the arms a build has fitted. */
export function barrelsOf(build: Build, content: Content): MechArms {
  const barrel = (id: string | null): BarrelLook | null => {
    if (id === null) return null;
    const arm = partOf(content, id, 'arm');
    return { length: arm.barrelLength, width: arm.barrelWidth };
  };
  return { leftArm: barrel(build.leftArm), rightArm: barrel(build.rightArm) };
}

/**
 * The player's mech on screen: its body and arms, the flash laid over them
 * after a hit, and the hitbox dot above everything. Its shapes are drawn
 * once, facing right, and only moved and turned each frame. They are drawn
 * again when the debug panel changes the look, or when an arm changes.
 */
export class MechView {
  private readonly body: Phaser.GameObjects.Graphics;
  private readonly flash: Phaser.GameObjects.Graphics;
  private readonly hitbox: Phaser.GameObjects.Graphics;
  /** A charging arm's glow, drawn afresh each frame. */
  private readonly charge: Phaser.GameObjects.Graphics;
  /** The barrels the shapes were drawn with. */
  private arms: MechArms = { leftArm: null, rightArm: null };
  /** The arm parts the shapes were drawn with: undefined before the first drawing. */
  private drawnLeft: string | null | undefined;
  private drawnRight: string | null | undefined;

  constructor(scene: Phaser.Scene) {
    this.body = scene.add.graphics().setDepth(LAYER.mechs);
    this.flash = scene.add.graphics().setDepth(LAYER.mechs);
    this.charge = scene.add.graphics().setDepth(LAYER.mechs);
    this.hitbox = scene.add.graphics().setDepth(LAYER.hitbox);
  }

  /** Draws every shape again, from the live tuning and the parts fitted now. */
  bake(tuning: Tuning, build: Build, content: Content): void {
    const arms = barrelsOf(build, content);
    this.arms = arms;
    drawMech(this.body, tuning.mech, arms, tuning.arms.spread);
    drawMechFlash(this.flash, tuning.mech, arms, tuning.arms.spread);
    drawHitbox(this.hitbox, tuning.player.hitboxRadius, tuning.hitbox);
    this.drawnLeft = build.leftArm;
    this.drawnRight = build.rightArm;
  }

  /** Draws the shapes again if an arm has changed since they were last drawn. */
  follow(tuning: Tuning, build: Build, content: Content): void {
    if (build.leftArm !== this.drawnLeft || build.rightArm !== this.drawnRight) {
      this.bake(tuning, build, content);
    }
  }

  /**
   * Puts the mech at (x, y) facing `aim`, `alpha` see-through, with the hit
   * flash at `flash` strength. A mech not `shown` vanishes, hitbox and all.
   */
  place(x: number, y: number, aim: number, alpha: number, flash: number, shown: boolean): void {
    this.body.setPosition(x, y).setRotation(aim).setAlpha(alpha).setVisible(shown);
    this.flash
      .setPosition(x, y)
      .setRotation(aim)
      .setAlpha(flash)
      .setVisible(shown && flash > 0);
    this.charge.setPosition(x, y).setRotation(aim).setVisible(shown);
    // The cockpit is the mech's centre.
    this.hitbox.setPosition(x, y).setVisible(shown);
  }

  /** Draws a glow at the tip of each charging arm's barrel, growing with its charge (0 to 1). */
  drawCharge(shares: PerArm<number>, tuning: Tuning): void {
    const g = this.charge;
    g.clear();
    const look = tuning.mech;
    g.fillStyle(toColor(look.chargeColor));
    for (const slot of ARM_SLOTS) {
      const barrel = this.arms[slot];
      const share = shares[slot];
      if (!barrel || share <= 0) continue;
      g.fillCircle(barrel.length, ARM_SIDE[slot] * tuning.arms.spread, look.chargeRadius * share);
    }
  }
}

/**
 * Draws the mech around the Graphics object's origin, facing right
 * (rotation 0): its body, with each arm's barrel running forward from its
 * mount, `spread` to the side. The shapes are placeholder art.
 */
export function drawMech(
  g: Phaser.GameObjects.Graphics,
  look: Tuning['mech'],
  arms: MechArms,
  spread: number,
): void {
  g.clear();
  const half = look.size / 2;
  g.fillStyle(toColor(look.bodyColor));
  g.fillRect(-half, -half, look.size, look.size);
  // The Canvas renderer ignores a line width of 0 and keeps the last one.
  if (look.edgeWidth > 0) {
    g.lineStyle(look.edgeWidth, toColor(look.edgeColor));
    g.strokeRect(-half, -half, look.size, look.size);
  }
  g.fillStyle(toColor(look.barrelColor));
  fillBarrels(g, arms, spread);
}

/**
 * Draws the mech's outline filled with its hit colour, the same way round as
 * drawMech. The scene lays it over the mech after a hit, fading it out.
 */
export function drawMechFlash(
  g: Phaser.GameObjects.Graphics,
  look: Tuning['mech'],
  arms: MechArms,
  spread: number,
): void {
  g.clear();
  const half = look.size / 2;
  g.fillStyle(toColor(look.hitColor));
  g.fillRect(-half, -half, look.size, look.size);
  fillBarrels(g, arms, spread);
}

/** Fills each arm's barrel in the current fill colour. Facing right, the left arm is above. */
function fillBarrels(g: Phaser.GameObjects.Graphics, arms: MechArms, spread: number): void {
  for (const slot of ARM_SLOTS) {
    const barrel = arms[slot];
    if (!barrel || barrel.length <= 0) continue;
    const y = ARM_SIDE[slot] * spread;
    g.fillRect(0, y - barrel.width / 2, barrel.length, barrel.width);
  }
}

/**
 * Draws the hitbox around the Graphics object's origin: a dot exactly the
 * size of the part bullets can hit, with its ring outside that size.
 */
export function drawHitbox(
  g: Phaser.GameObjects.Graphics,
  radius: number,
  look: Tuning['hitbox'],
): void {
  g.clear();
  g.fillStyle(toColor(look.color));
  g.fillCircle(0, 0, radius);
  if (look.outlineWidth > 0) {
    g.lineStyle(look.outlineWidth, toColor(look.outlineColor));
    g.strokeCircle(0, 0, radius + look.outlineWidth / 2);
  }
}
