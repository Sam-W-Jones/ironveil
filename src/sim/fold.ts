import type { MechStats } from './build';
import type { Dash } from './dash';
import type { Player } from './player';

/**
 * A dash that folds (Phase 12: a dash's `folds`). One marks the floor where it
 * began, and the next goes back to the mark whatever is in the way, from
 * however far off, in the time any dash takes. The mark stays until then, or
 * until you leave the room.
 */

/** Below this a way has no direction, in pixels. */
const HERE = 1e-6;

/**
 * Aims a dash that has just begun. With a mark it goes there, and the mark is
 * gone; with none it leaves one, and goes the way it was asked to. Returns
 * whether it goes back.
 */
export function foldDash(player: Player, dash: Dash): boolean {
  const { strange } = player;
  const { mark } = strange;
  if (!mark) {
    strange.mark = { x: player.x, y: player.y };
    return false;
  }
  const dx = mark.x - player.x;
  const dy = mark.y - player.y;
  const far = Math.hypot(dx, dy);
  if (far > HERE) {
    dash.dirX = dx / far;
    dash.dirY = dy / far;
  }
  dash.reach = far;
  strange.mark = null;
  return true;
}

/** Drops a mark that no dash would go back to, once other legs are on, or these are offline. */
export function keepMark({ strange }: Player, { dash }: MechStats): void {
  if (!dash.folds) strange.mark = null;
}
