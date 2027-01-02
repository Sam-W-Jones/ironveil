import type { PatternDef } from '../data/schemas';
import type { Beam, BeamHold } from './gear';
import type { Bearing } from './mounts';
import { spreadOffset, type Muzzle } from './patterns';
import type { Sky } from './shells';
import type { GearSlot } from './slots';
import { stepsIn } from './time';

/**
 * Shots that are beams (a pattern's `ray`): there at once, from the barrel to
 * the first wall, in place of a bullet. They stand a moment, held by the mech
 * that fired them, and what they do is in beams.ts.
 */

/** Where your beams go, and the mech that holds those being fired now: none for a drone's, or an echo's. */
export interface Deck {
  readonly beams: Beam[];
  readonly who: number;
  readonly mech: Bearing | null;
}

/** How far a beam looks for a wall to end at. */
export const BEAM_REACH = 2000;
/** The most of them at once: past it, the oldest go. */
const MOST_BEAMS = 32;

/** How a mech holds a beam that starts at (x, y) and points along `angle`. */
export function heldBy(mech: Bearing, x: number, y: number, angle: number): BeamHold {
  const [dx, dy] = [x - mech.x, y - mech.y];
  const { aim } = mech;
  const [cos, sin] = [Math.cos(aim), Math.sin(aim)];
  return { ahead: dx * cos + dy * sin, aside: dy * cos - dx * sin, aim, toe: angle - aim };
}

export function addBeam(beams: Beam[], beam: Omit<Beam, 'length' | 'age' | 'struck' | 'marks'>) {
  if (beams.length >= MOST_BEAMS) beams.shift();
  beams.push({ ...beam, length: 0, age: 0, struck: [], marks: [] });
}

/** Fires a volley of them: each as a bullet of the pattern would fly, and a row of them side by side. */
export function castVolley(
  pattern: PatternDef,
  centre: number,
  damage: number,
  muzzle: Muzzle,
  { deck, maker }: Sky,
): void {
  const { ray, wall, bulletsPerVolley: count } = pattern;
  if (!ray || !deck) return;
  const { beams, who, mech } = deck;
  const hard = muzzle.hard ?? 1;
  for (let i = 0; i < count; i++) {
    const angle = wall ? centre : centre + spreadOffset(pattern, i);
    const beside = wall && count > 1 ? (i / (count - 1) - 0.5) * wall.width : 0;
    const x = muzzle.x - Math.sin(angle) * beside;
    const y = muzzle.y + Math.cos(angle) * beside;
    addBeam(beams, {
      ...{ who, x, y, angle, turn: 0, hold: mech && heldBy(mech, x, y, angle) },
      ...{ barrel: muzzle.reach, range: muzzle.reach + (pattern.range ?? BEAM_REACH) },
      ...{ halfWidth: pattern.bulletRadius, damage: damage * hard, behind: ray.behind },
      slot: maker as GearSlot,
      ...{ steps: Math.ceil(stepsIn(ray.ms)), fade: Math.ceil(stepsIn(ray.fadeMs)), thin: true },
      burst: pattern.burst === undefined ? null : { id: pattern.burst, hard },
    });
  }
}
