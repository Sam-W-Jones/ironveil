import { mix } from './curve';

/**
 * How the mech holds itself at each moment of a launch, over what its own
 * skeleton does standing. Turns are in degrees and lengths in model units.
 * Legs go by shares of their own length, so that one stance suits a light
 * frame and a heavy one. Left is the mech's own.
 */
export interface Stance {
  /** The hips: how far they sink and come forward, and how far they nod, tip to the left and turn to it. */
  down: number;
  ahead: number;
  nod: number;
  tip: number;
  turn: number;
  /** The same turns of the chest over the hips, and of the head over the chest. */
  chestNod: number;
  chestTip: number;
  chestTurn: number;
  headNod: number;
  headTurn: number;
  /** How far an arm swings forward, away from the body and about itself, and how far its elbow and its wrist bend. */
  leftRaise: number;
  leftOut: number;
  leftTwist: number;
  leftBend: number;
  leftWrist: number;
  rightRaise: number;
  rightOut: number;
  rightTwist: number;
  rightBend: number;
  rightWrist: number;
  /** 1 with the feet where they stand, 0 with the legs free: then how long each is, how far it goes forward and out, and where its toes point. */
  plant: number;
  leftReach: number;
  leftAhead: number;
  leftSide: number;
  leftToe: number;
  rightReach: number;
  rightAhead: number;
  rightSide: number;
  rightToe: number;
  /** How much of the arms and the body is this stance, and how much the skeleton's own rest. */
  own: number;
}

/** On its feet, as it stands in a fight. */
export const STANDING: Stance = {
  ...{ down: 0, ahead: 0, nod: 0, tip: 0, turn: 0 },
  ...{ chestNod: 0, chestTip: 0, chestTurn: 0, headNod: 0, headTurn: 0 },
  ...{ leftRaise: 0, leftOut: 14, leftTwist: 0, leftBend: 22, leftWrist: 0 },
  ...{ rightRaise: 0, rightOut: 14, rightTwist: 0, rightBend: 22, rightWrist: 0 },
  plant: 1,
  ...{ leftReach: 0.93, leftAhead: 4, leftSide: 8, leftToe: 26 },
  ...{ rightReach: 0.9, rightAhead: -5, rightSide: 8, rightToe: 30 },
  own: 0,
};

/** Hung from above, its legs loose. */
export const HUNG: Stance = { ...STANDING, plant: 0 };

/** Its knees have given under it. */
export const LANDED: Stance = {
  ...STANDING,
  ...{ down: 0.95, nod: 5, chestNod: 13, headNod: 7 },
  ...{ leftOut: 24, leftBend: 34, rightOut: 24, rightBend: 34 },
  own: 0.75,
};

/** Low over its feet, its elbows back: it knows what is coming. */
export const BRACED: Stance = {
  ...STANDING,
  ...{ down: 2.2, ahead: 0.75, nod: 20, chestNod: 27, headNod: -40 },
  ...{ leftRaise: -46, leftOut: 32, leftTwist: 14, leftBend: 84, leftWrist: -6 },
  ...{ rightRaise: -46, rightOut: 32, rightTwist: 14, rightBend: 84, rightWrist: -6 },
  own: 1,
};

/** Riding the sled, its arms dragged back by the speed. */
export const DRIVEN: Stance = {
  ...STANDING,
  ...{ down: 2.3, ahead: 0.6, nod: 20, chestNod: 26, headNod: -40 },
  ...{ leftRaise: -66, leftOut: 38, leftTwist: 0, leftBend: 26, leftWrist: 0 },
  ...{ rightRaise: -66, rightOut: 38, rightTwist: 0, rightBend: 26, rightWrist: 0 },
  own: 1,
};

/** Clear of the muzzle, all of it in one line, its face to where it is going. */
export const THROWN: Stance = {
  ...STANDING,
  ...{ nod: 0, chestNod: -12, headNod: -46 },
  ...{ leftRaise: -46, leftOut: 20, leftTwist: 0, leftBend: 14, leftWrist: 0 },
  ...{ rightRaise: -52, rightOut: 24, rightTwist: 0, rightBend: 18, rightWrist: 0 },
  plant: 0,
  ...{ leftReach: 0.95, leftAhead: -26, leftSide: 6, leftToe: 58 },
  ...{ rightReach: 0.86, rightAhead: -10, rightSide: 7, rightToe: 50 },
  own: 1,
};

/** The pose, for one armed on the left: it comes at the lens, its weapon thrust out before it, the other fist drawn back, one knee up. */
export const POSED: Stance = {
  ...STANDING,
  ...{ nod: 8, tip: -7, turn: -12 },
  ...{ chestNod: -2, chestTip: 6, chestTurn: -20, headNod: -28, headTurn: 29 },
  ...{ leftRaise: 50, leftOut: 68, leftTwist: 0, leftBend: 4, leftWrist: 0 },
  ...{ rightRaise: -48, rightOut: 58, rightTwist: 10, rightBend: 58, rightWrist: 0 },
  plant: 0,
  ...{ leftReach: 0.97, leftAhead: -42, leftSide: 5, leftToe: 58 },
  ...{ rightReach: 0.64, rightAhead: 62, rightSide: 18, rightToe: 30 },
  own: 1,
};

/** Head first, drawn in. */
export const DIVING: Stance = {
  ...STANDING,
  ...{ chestNod: 6, headNod: -30 },
  ...{ leftRaise: -28, leftOut: 14, leftTwist: 0, leftBend: 12, leftWrist: 0 },
  ...{ rightRaise: -28, rightOut: 14, rightTwist: 0, rightBend: 12, rightWrist: 0 },
  plant: 0,
  ...{ leftReach: 0.97, leftAhead: -12, leftSide: 4, leftToe: 62 },
  ...{ rightReach: 0.94, rightAhead: -20, rightSide: 4, rightToe: 62 },
  own: 1,
};

const KEYS = Object.keys(STANDING) as (keyof Stance)[];
/** What turns the other way in a mirror. */
const TURNS = new Set<keyof Stance>(['tip', 'turn', 'chestTip', 'chestTurn', 'headTurn']);

/** The same stance as a mirror shows it. */
export function mirrored(from: Stance): Stance {
  const out = { ...from };
  for (const key of KEYS) {
    const other = key.startsWith('left')
      ? key.replace('left', 'right')
      : key.replace('right', 'left');
    out[key] = from[other as keyof Stance] * (TURNS.has(key) ? -1 : 1);
  }
  return out;
}

/** Writes the stance that is `share` of the way from one to another, and gives it back. */
export function mixStance(out: Stance, from: Stance, to: Stance, share: number): Stance {
  for (const key of KEYS) out[key] = mix(from[key], to[key], share);
  return out;
}
