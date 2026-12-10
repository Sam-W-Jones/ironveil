import type Phaser from 'phaser';
import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import type { PartDef, Point } from '../data/schemas';
import { salvageInReach, type Floor } from '../sim/salvage';
import { toColor } from './color';
import { LAYER } from './layers';

/** Turns each part a little more than the last, so the floor looks strewn rather than lined up. */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

/** Feet on the floor sit this far either side of where the body would be, before scaling. */
const FOOT_GAP = 12;

/**
 * Parts on the floor: each is drawn in the salvage colour, in the shape it
 * has on the mech, inside a faint ring. The ring of the part E would pick up
 * is drawn stronger. A part dropped while offline is filled dark. They are
 * drawn afresh each frame: there are only a few.
 */
export class SalvageView {
  private readonly graphics: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.graphics = scene.add.graphics().setDepth(LAYER.salvage);
  }

  /** Draws everything on the floor, with the ring strong on the part within reach of `mech`. */
  draw(floor: Floor, mech: Point, content: Content, tuning: Tuning): void {
    const g = this.graphics;
    const look = tuning.salvage;
    g.clear();
    const near = salvageInReach(floor, mech, look.reach);
    for (const item of floor.items) {
      const part = content.parts.get(item.partId);
      if (!part) continue;
      if (look.ringWidth > 0) {
        const alpha = item === near ? look.reachAlpha : look.ringAlpha;
        g.lineStyle(look.ringWidth, toColor(look.color), alpha);
        g.strokeCircle(item.x, item.y, look.ringRadius);
      }
      g.save();
      g.translateCanvas(item.x, item.y);
      g.rotateCanvas(item.id * GOLDEN_ANGLE);
      g.scaleCanvas(look.scale, look.scale);
      g.fillStyle(toColor(item.offline ? tuning.mech.offlineColor : look.color));
      fillPart(g, part);
      g.restore();
    }
  }
}

/** Fills a part's shape around the origin, as it looks on the mech, facing right. */
function fillPart(g: Phaser.GameObjects.Graphics, part: PartDef): void {
  switch (part.slot) {
    case 'core':
    case 'head': {
      const { size } = part.look;
      g.fillRect(-size / 2, -size / 2, size, size);
      return;
    }
    case 'legs': {
      const { shape, length, width } = part.look;
      if (shape === 'skirt') {
        g.fillRect(-length / 2, -width / 2, length, width);
        return;
      }
      g.fillRect(-length / 2, -FOOT_GAP - width, length, width);
      g.fillRect(-length / 2, FOOT_GAP, length, width);
      return;
    }
    case 'arm':
      g.fillRect(
        -part.barrelLength / 2,
        -part.barrelWidth / 2,
        part.barrelLength,
        part.barrelWidth,
      );
      return;
    case 'back': {
      const { length, width } = part.look;
      g.fillRect(-length / 2, -width / 2, length, width);
      return;
    }
  }
}
