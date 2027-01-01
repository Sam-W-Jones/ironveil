import type { Content } from '../../data/content';
import type { FormId } from '../../data/modelIds';
import type { PoseDef, StanceKind } from '../../data/sceneSchemas';
import type { Build } from '../../sim/build';
import { wearOf } from '../wear';

/**
 * How your mech holds itself with the parts it has, put as a pose, for a
 * body on the same bones that faces it to take, side for side as a mirror
 * would: a gun in the hand is up, a hand with none hangs, and it stands as
 * your kind of legs do.
 */

/** What legs like yours make of a body on two plain ones. */
const LIKE: Readonly<Record<StanceKind, PoseDef>> = {
  plain: {},
  // On bent knees, with its weight forward.
  reversed: {
    hips: { down: 0.13, nod: 7 },
    leftLeg: { ahead: 0.1, out: 0.03 },
    rightLeg: { ahead: -0.14, out: 0.03, toe: 10 },
  },
  // Low and wide, and the more so the more it carries.
  four: {
    hips: { down: 0.16, nod: 4 },
    leftLeg: { out: 0.17, ahead: 0.1 },
    rightLeg: { out: 0.17, ahead: -0.1 },
  },
  six: {
    hips: { down: 0.22, nod: 6 },
    leftLeg: { out: 0.2, ahead: 0.1 },
    rightLeg: { out: 0.2, ahead: -0.1 },
  },
  // Square to you, as a hull stands.
  tracks: {
    hips: { down: 0.2, nod: 2 },
    leftLeg: { out: 0.2 },
    rightLeg: { out: 0.2 },
  },
};

/** Whether each hand of a build has a gun in it. */
export type Held = Readonly<Record<'left' | 'right', boolean>>;

export function heldBy(build: Build, content: Content): Held {
  const { left, right } = wearOf(build, content);
  return { left: left?.mount === 'hand', right: right?.mount === 'hand' };
}

/** What fills a hand so that no fist can be planted: a blade, or a shield. */
const FULL: readonly FormId[] = ['arc-blade', 'bulwark-shield'];

/** Whether each hand of a build has one of those in it. */
export function fullOf(build: Build, content: Content): Held {
  const { left, right } = wearOf(build, content);
  return {
    left: left !== null && FULL.includes(left.form),
    right: right !== null && FULL.includes(right.form),
  };
}

/** Whether either arm of a build is one of these forms, as it is worn. */
export function hasOneOf(forms: ReadonlySet<FormId>, build: Build, content: Content): boolean {
  const { left, right } = wearOf(build, content);
  return [left, right].some((arm) => arm !== null && forms.has(arm.form));
}

/** `yours` and `theirs` say which hands hold a gun: yours, and those of the body that takes the pose. */
export function poseOfYours(yours: Held, theirs: Held, stance: StanceKind): PoseDef {
  const one = (held: Held): boolean => held.left !== held.right;
  // With one gun each, theirs answers yours, whichever hand it is in.
  const up: Held = one(yours) && one(theirs) ? theirs : { left: yours.right, right: yours.left };
  return {
    ...LIKE[stance],
    leftArm: { aim: up.left ? 1 : 0 },
    rightArm: { aim: up.right ? 1 : 0 },
  };
}

/** A pose for a scene played the other way round, which will turn it back. */
export const swapped = (pose: PoseDef): PoseDef => ({
  ...pose,
  leftArm: pose.rightArm,
  rightArm: pose.leftArm,
  leftLeg: pose.rightLeg,
  rightLeg: pose.leftLeg,
});
