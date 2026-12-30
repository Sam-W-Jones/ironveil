import type { Tuning } from '../config/tuning';
import type { Point } from '../data/schemas';
import type { StageView } from '../stage/space';

/** An arrow at the edge of the view toward something outside it, in the view's pixels. */
export interface EdgeMark extends Point {
  /** The way it points, in radians. */
  readonly angle: number;
  /** 0 to 1: weaker the farther off it is. */
  readonly strength: number;
}

/**
 * Where to put the arrow for something at `at` in the room, `radius` across,
 * or null while any of it can be seen. It lies on the straight line from the
 * middle of the view, `edge` inside the view's border.
 */
export function edgeMark(
  at: Point,
  radius: number,
  view: StageView,
  { runHud: { edgeInset, edgeFade } }: Tuning,
): EdgeMark | null {
  const { width, height, zoom } = view;
  const dx = (at.x - view.x) * zoom;
  const dy = (at.y - view.y) * zoom;
  const seen = radius * zoom;
  const outX = Math.abs(dx) - width / 2 - seen;
  const outY = Math.abs(dy) - height / 2 - seen;
  if (outX <= 0 && outY <= 0) return null;
  const reach = Math.min(
    (width / 2 - edgeInset) / Math.max(1e-6, Math.abs(dx)),
    (height / 2 - edgeInset) / Math.max(1e-6, Math.abs(dy)),
  );
  const away = Math.max(outX, outY);
  return {
    x: width / 2 + dx * reach,
    y: height / 2 + dy * reach,
    angle: Math.atan2(dy, dx),
    strength: Math.max(0.25, 1 - away / Math.max(1, edgeFade)),
  };
}
