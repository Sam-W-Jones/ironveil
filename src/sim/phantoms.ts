import type { Point } from '../data/schemas';
import type { Arena } from './arena';
import { addPhantom, offFloor, type BulletStore } from './bullets';
import type { Rng } from './rng';
import type { World } from './world';

/**
 * Phantoms (plan, Phase 5). While your build has any exposure, a volley the
 * enemies fire may be doubled by a phantom one, turned a few degrees from it.
 * A phantom flies like the bullet it doubles, but passes through you and
 * cover, and does nothing. Whatever clears bullets clears it too.
 */

/** What doubles the enemies' volleys now. */
export interface PhantomSource {
  /** A generator only phantoms draw from, so the rest of a fight is the same with them or without. */
  readonly rng: Rng;
  /** The chance that a volley is doubled. */
  readonly chance: number;
  /** How far the phantom volley is turned, to either side, in radians. */
  readonly turn: number;
}

/** What doubles the enemies' volleys at this much exposure, or null when nothing does. */
export function phantomsOf(
  { tuning, phantomRng: rng }: World,
  exposure: number,
): PhantomSource | null {
  const { chancePerPoint, mostChance, turnDeg } = tuning.phantoms;
  const chance = Math.min(mostChance, exposure * chancePerPoint);
  return chance > 0 ? { rng, chance, turn: (turnDeg * Math.PI) / 180 } : null;
}

/**
 * Doubles the volley just fired, by chance: the bullets from index `from` to
 * the end of the store. The phantom one is turned about `centre`, where the
 * shooter is. It draws once for each volley, whatever comes of it.
 */
export function doubleVolley(
  bullets: BulletStore,
  from: number,
  centre: Point,
  arena: Arena,
  source: PhantomSource | null,
): void {
  const end = bullets.count;
  if (!source || end <= from) return;
  const roll = source.rng.next();
  if (roll >= source.chance) return;
  const angle = roll < source.chance / 2 ? -source.turn : source.turn;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  for (let i = from; i < end; i++) {
    const vx = bullets.vx[i];
    const vy = bullets.vy[i];
    // One that lies still, as a mine does, would lie on top of the real one.
    if (vx === 0 && vy === 0) continue;
    const dx = bullets.x[i] - centre.x;
    const dy = bullets.y[i] - centre.y;
    const x = centre.x + dx * cos - dy * sin;
    const y = centre.y + dx * sin + dy * cos;
    if (offFloor(x, y, bullets.radius[i], arena)) continue;
    addPhantom(bullets, i, x, y, vx * cos - vy * sin, vx * sin + vy * cos);
  }
}
