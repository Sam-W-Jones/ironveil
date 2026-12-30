/**
 * Arcs: what a blade cuts, what a shield covers, and as a full circle, what a
 * blast reaches. Everything takes plain numbers, so checking every bullet
 * makes no garbage.
 */
export interface Arc {
  /** The point it is measured from, such as the mech's centre. */
  readonly x: number;
  readonly y: number;
  /** How far out it goes, in pixels. */
  readonly reach: number;
  /** The way its middle points, in radians. */
  readonly heading: number;
  /** How far it goes to either side of its middle, in radians: PI for a full circle. */
  readonly half: number;
}

/** Half of an arc given in degrees, in radians. */
export const halfArc = (degrees: number): number => (degrees * Math.PI) / 360;

/** Whether any of a circle is inside the arc: the whole slice, from its point out to its reach. */
export function circleMeetsArc(x: number, y: number, radius: number, arc: Arc): boolean {
  const dx = x - arc.x;
  const dy = y - arc.y;
  const most = arc.reach + radius;
  if (dx * dx + dy * dy >= most * most) return false;
  if (arc.half >= Math.PI) return true;
  // Turned so that the arc points along x, and folded over so that y is not negative.
  const cos = Math.cos(arc.heading);
  const sin = Math.sin(arc.heading);
  const along = dx * cos + dy * sin;
  const side = Math.abs(dy * cos - dx * sin);
  if (Math.atan2(side, along) <= arc.half) return true;
  // Beside it: it still counts if it laps over the arc's straight edge.
  const edgeX = Math.cos(arc.half);
  const edgeY = Math.sin(arc.half);
  const at = Math.min(arc.reach, Math.max(0, along * edgeX + side * edgeY));
  const gapX = along - edgeX * at;
  const gapY = side - edgeY * at;
  return gapX * gapX + gapY * gapY < radius * radius;
}

/**
 * Whether a circle came in through the arc's rim on its way from one place to
 * another, both given from the arc's centre. One that was inside already did
 * not, nor did one that came in past the ends of the rim.
 */
export function crossesRim(
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  radius: number,
  arc: Arc,
): boolean {
  const reach = arc.reach + radius;
  const dx = toX - fromX;
  const dy = toY - fromY;
  // Where |from + t × d| = reach: a t² + 2b t + c = 0, and the way in is the first of the two.
  const c = fromX * fromX + fromY * fromY - reach * reach;
  const b = fromX * dx + fromY * dy;
  if (c < 0 || b >= 0) return false;
  const a = dx * dx + dy * dy;
  const inside = b * b - a * c;
  if (inside < 0) return false;
  const t = (-b - Math.sqrt(inside)) / a;
  if (t > 1) return false;
  if (arc.half >= Math.PI) return true;
  const turn = Math.atan2(fromY + dy * t, fromX + dx * t) - arc.heading;
  // The smaller way round, and a little more for the circle's own width.
  const off = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
  return off <= arc.half + radius / reach;
}
