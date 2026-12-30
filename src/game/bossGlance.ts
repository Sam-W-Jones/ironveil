import type { Tuning } from '../config/tuning';
import { isActive } from '../sim/enemy';
import type { World } from '../sim/world';
import { easeToward } from './cameraLean';
import type { Vec } from './controls';

const NOWHERE: Vec = { x: 0, y: 0 };

/**
 * How far along one axis to move a view `size` across, from `middle`, to have
 * `at` in it with `room` to spare on both sides: no further than that takes,
 * and never so far that the mech comes nearer the edge than `keep`.
 */
export function shiftToShow(
  { middle, mech, at }: { readonly middle: number; readonly mech: number; readonly at: number },
  { size, arena }: { readonly size: number; readonly arena: number },
  { room, keep }: { readonly room: number; readonly keep: number },
): number {
  const half = size / 2;
  const between = (value: number, least: number, most: number): number =>
    Math.max(least, Math.min(most, value));
  // The view stops at the walls, whatever it is told.
  const now = between(middle, half, Math.max(half, arena - half));
  const shown = between(now, at + room - half, at - room + half);
  const kept = between(shown, mech + keep - half, mech - keep + half);
  return kept === now ? 0 : kept - middle;
}

/**
 * Moves the view toward a boss that is waking out of sight, and back once it
 * is awake. Most are set down in view: this is for one that stands in the
 * middle of its room, whichever door you came in by.
 */
export class BossGlance {
  private by = NOWHERE;

  /** Looks straight again at once. */
  reset(): void {
    this.by = NOWHERE;
  }

  /** Moves on by a frame, for a view whose middle would be at `middle`. Returns how far to move it. */
  look(world: World, mech: Vec, middle: Vec, frameMs: number, tuning: Tuning): Vec {
    const { enemies, arena, refit } = world;
    const { bossLookPad, bossLookKeep, bossLookMs } = tuning.camera;
    const waking = refit
      ? undefined
      : enemies.find((enemy) => enemy.def.rank === 'boss' && !isActive(enemy, tuning.enemies));
    let target = NOWHERE;
    if (waking) {
      const spare = { room: waking.def.radius + bossLookPad, keep: bossLookKeep };
      const along = (axis: 'x' | 'y', size: number, across: number): number =>
        shiftToShow(
          { middle: middle[axis], mech: mech[axis], at: waking[axis] },
          { size, arena: across },
          spare,
        );
      target = {
        x: along('x', tuning.view.width, arena.width),
        y: along('y', tuning.view.height, arena.height),
      };
    }
    this.by = easeToward(this.by, target, frameMs, bossLookMs);
    return this.by;
  }
}
