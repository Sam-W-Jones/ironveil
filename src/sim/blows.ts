import type { World } from './world';

/**
 * What the melee arms have just done to the room, for the stage to draw and
 * nothing else to read: the ring of a maul, the burst of a thrown weight, an
 * enemy thrown against a wall, a pile driver's blow, a rush that arrives.
 */
export interface Blow {
  readonly kind: 'ring' | 'burst' | 'slam' | 'pile' | 'arrive';
  readonly x: number;
  readonly y: number;
  /** How far it reaches. */
  readonly radius: number;
  /** The way it went, in radians. */
  readonly angle: number;
  /** Steps since: 0 in the step it was. */
  age: number;
}

/** Kept this long, in steps: as long as the stage may take to draw one. */
const KEPT = 45;
/** More than this many at once are not worth showing. */
const MOST = 24;

export function noteBlow(
  { blows }: World,
  kind: Blow['kind'],
  { x, y }: { readonly x: number; readonly y: number },
  radius: number,
  angle = 0,
): void {
  if (blows.length >= MOST) blows.shift();
  blows.push({ kind, x, y, radius, angle, age: 0 });
}

/** Ages them, and forgets the old ones. */
export function ageBlows({ blows }: World): void {
  for (const blow of blows) blow.age += 1;
  let old = 0;
  while (old < blows.length && blows[old].age > KEPT) old += 1;
  blows.splice(0, old);
}
