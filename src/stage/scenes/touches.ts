import { Vector3 } from 'three';
import type { Mech } from '../../models/mech';
import type { BodyPiece } from '../../models/skeleton';
import { SHADOW, type FightMarks } from '../fightMarks';
import { roomYOf, type Space } from '../space';
import { FOOT } from './onFloor';

/** What a mech may rest on the floor besides its feet: the joint, and how high that is when it does, in model units. */
const HANDS: readonly (readonly [piece: BodyPiece, high: number])[] = [
  ['leftHand', 0.9],
  ['rightHand', 0.9],
];
const KNEES: typeof HANDS = [
  ['leftShin', 1.1],
  ['rightShin', 1.1],
];
/** How wide the shade under such a place is, how dark, and how far over the floor it still has one, in model units. */
const TOUCH = { wide: 1.7, dark: 0.85, over: 1.5 };

const at = new Vector3();
const way = new Vector3();

/** Every place a mech may touch the floor with, on the stage, `high` over it by so much that it does. */
function eachTouch(mech: Mech, unit: number, visit: (high: number) => void): void {
  const { nodes } = mech.rig;
  for (const [piece, high] of mech.under ? HANDS : [...HANDS, ...KNEES]) {
    nodes[piece].getWorldPosition(at);
    visit(at.y / unit - high);
  }
  for (const foot of mech.feet) {
    foot.getWorldPosition(at);
    visit(at.y / unit - FOOT);
  }
}

/**
 * A close dark shade wherever a mech touches the floor, or nearly does. A
 * camera low down sees past the wide one under the middle of it, and without
 * these its fists and its feet would seem to float.
 */
export function shadeTouches(mech: Mech, marks: FightMarks, space: Space, unit: number): void {
  eachTouch(mech, unit, (high) => {
    const over = Math.max(0, high) / TOUCH.over;
    if (over >= 1) return;
    marks.onFloor(at.x, roomYOf(space, at.z), TOUCH.wide * unit, SHADOW, TOUCH.dark * (1 - over));
  });
}

/** Where a mech touches the floor, or nearly does, on the stage. Of a shin that lies on it, both ends and the middle. */
export function touchesOf(mech: Mech, unit: number): Vector3[] {
  const touches: Vector3[] = [];
  eachTouch(mech, unit, (high) => {
    if (high < TOUCH.over) touches.push(at.clone());
  });
  if (mech.under) return touches;
  for (const [piece] of KNEES) {
    const foot = piece === 'leftShin' ? 'leftFoot' : 'rightFoot';
    mech.rig.nodes[piece].getWorldPosition(at);
    if (at.y / unit > 2) continue;
    touches.push(at.clone().lerp(mech.rig.nodes[foot].getWorldPosition(way), 0.5));
  }
  return touches;
}
