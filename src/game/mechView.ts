import type Phaser from 'phaser';
import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import { ARM_SIDE } from '../sim/arms';
import { partOf, SLOT_NAMES, type Build } from '../sim/build';
import { ARM_SLOTS, type PerArm } from '../sim/weapon';
import { toColor } from './color';
import { LAYER } from './layers';

/** An arm's barrel as drawn, from its part. */
export interface BarrelLook {
  readonly length: number;
  readonly width: number;
}

/** The mech's parts as drawn, from their data: see the `look` of each in parts.json. */
export interface MechLook {
  /** The core: the body, a square this size. */
  readonly size: number;
  readonly legs: {
    readonly shape: 'feet' | 'skirt';
    readonly length: number;
    readonly width: number;
  };
  /** Each arm's barrel, or null where the arm is empty. */
  readonly arms: PerArm<BarrelLook | null>;
  /** The head, a square this size at the front of the body, or null for none. */
  readonly head: number | null;
  /** The back part, a block behind the body, or null for none. */
  readonly back: { readonly length: number; readonly width: number } | null;
}

/** How the parts a build has fitted are drawn. */
export function lookOf(build: Build, content: Content): MechLook {
  const barrel = (id: string | null): BarrelLook | null => {
    if (id === null) return null;
    const arm = partOf(content, id, 'arm');
    return { length: arm.barrelLength, width: arm.barrelWidth };
  };
  return {
    size: partOf(content, build.core, 'core').look.size,
    legs: partOf(content, build.legs, 'legs').look,
    arms: { leftArm: barrel(build.leftArm), rightArm: barrel(build.rightArm) },
    head: build.head === null ? null : partOf(content, build.head, 'head').look.size,
    back: build.back === null ? null : partOf(content, build.back, 'back').look,
  };
}

/** One string for every part a build has fitted, to tell when any of them changes. */
const fittedKey = (build: Build): string => SLOT_NAMES.map((slot) => build[slot]).join('|');

/**
 * The player's mech on screen: its parts, the flash laid over them after a
 * hit, a charging arm's glow and the hitbox dot above everything. Its shapes
 * are drawn once, facing right, and only moved and turned each frame. They
 * are drawn again when the debug panel changes the look, or a part changes.
 */
export class MechView {
  private readonly body: Phaser.GameObjects.Graphics;
  private readonly flash: Phaser.GameObjects.Graphics;
  private readonly hitbox: Phaser.GameObjects.Graphics;
  /** A charging arm's glow, drawn afresh each frame. */
  private readonly charge: Phaser.GameObjects.Graphics;
  /** The barrels the shapes were drawn with. */
  private arms: MechLook['arms'] = { leftArm: null, rightArm: null };
  /** The parts the shapes were drawn with: undefined before the first drawing. */
  private drawn: string | undefined;

  constructor(scene: Phaser.Scene) {
    this.body = scene.add.graphics().setDepth(LAYER.mechs);
    this.flash = scene.add.graphics().setDepth(LAYER.mechs);
    this.charge = scene.add.graphics().setDepth(LAYER.mechs);
    this.hitbox = scene.add.graphics().setDepth(LAYER.hitbox);
  }

  /** Draws every shape again, from the live tuning and the parts fitted now. */
  bake(tuning: Tuning, build: Build, content: Content): void {
    const look = lookOf(build, content);
    this.arms = look.arms;
    const spread = tuning.arms.spread;
    drawMech(this.body, tuning.mech, look, spread);
    drawMechFlash(this.flash, tuning.mech, look, spread);
    drawHitbox(this.hitbox, tuning.player.hitboxRadius, tuning.hitbox);
    this.drawn = fittedKey(build);
  }

  /** Draws the shapes again if a part has changed since they were last drawn. */
  follow(tuning: Tuning, build: Build, content: Content): void {
    if (fittedKey(build) !== this.drawn) this.bake(tuning, build, content);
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
 * (rotation 0), from the bottom up: the legs under the body, the back part
 * behind it, the body with its edge, each arm's barrel running forward from
 * its mount, `spread` to the side, and the head at the front. The shapes are
 * placeholder art.
 */
export function drawMech(
  g: Phaser.GameObjects.Graphics,
  colours: Tuning['mech'],
  look: MechLook,
  spread: number,
): void {
  g.clear();
  const half = look.size / 2;
  g.fillStyle(toColor(colours.edgeColor));
  fillLegs(g, look);
  fillBack(g, look);
  g.fillStyle(toColor(colours.bodyColor));
  g.fillRect(-half, -half, look.size, look.size);
  // The Canvas renderer ignores a line width of 0 and keeps the last one.
  if (colours.edgeWidth > 0) {
    g.lineStyle(colours.edgeWidth, toColor(colours.edgeColor));
    g.strokeRect(-half, -half, look.size, look.size);
  }
  g.fillStyle(toColor(colours.barrelColor));
  fillBarrels(g, look, spread);
  g.fillStyle(toColor(colours.edgeColor));
  fillHead(g, look);
}

/**
 * Draws the mech's outline filled with its hit colour, the same way round as
 * drawMech. The scene lays it over the mech after a hit, fading it out.
 */
export function drawMechFlash(
  g: Phaser.GameObjects.Graphics,
  colours: Tuning['mech'],
  look: MechLook,
  spread: number,
): void {
  g.clear();
  const half = look.size / 2;
  g.fillStyle(toColor(colours.hitColor));
  fillLegs(g, look);
  fillBack(g, look);
  g.fillRect(-half, -half, look.size, look.size);
  fillBarrels(g, look, spread);
  fillHead(g, look);
}

/** Fills the legs: a foot either side of the body, or a skirt under all of it. */
function fillLegs(g: Phaser.GameObjects.Graphics, look: MechLook): void {
  const { shape, length, width } = look.legs;
  if (shape === 'skirt') {
    g.fillRect(-length / 2, -width / 2, length, width);
    return;
  }
  const out = look.size / 2;
  g.fillRect(-length / 2, -out - width, length, width);
  g.fillRect(-length / 2, out, length, width);
}

/** Fills the back part, against the back of the body. */
function fillBack(g: Phaser.GameObjects.Graphics, look: MechLook): void {
  if (!look.back) return;
  const { length, width } = look.back;
  g.fillRect(-look.size / 2 - length, -width / 2, length, width);
}

/** Fills the head, centred on the front edge of the body. */
function fillHead(g: Phaser.GameObjects.Graphics, look: MechLook): void {
  if (look.head === null) return;
  g.fillRect(look.size / 2 - look.head / 2, -look.head / 2, look.head, look.head);
}

/** Fills each arm's barrel in the current fill colour. Facing right, the left arm is above. */
function fillBarrels(g: Phaser.GameObjects.Graphics, look: MechLook, spread: number): void {
  for (const slot of ARM_SLOTS) {
    const barrel = look.arms[slot];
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
