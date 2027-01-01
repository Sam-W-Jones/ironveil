import { mix, smooth } from './curve';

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

/** Its fire has gone out, at the top of its way: its arms float off it, and a knee comes up. */
export const TIPPING: Stance = {
  ...STANDING,
  ...{ nod: 4, chestNod: 16, headNod: 14 },
  ...{ leftRaise: -6, leftOut: 44, leftTwist: 0, leftBend: 52, leftWrist: 4 },
  ...{ rightRaise: 4, rightOut: 38, rightTwist: 0, rightBend: 62, rightWrist: 4 },
  plant: 0,
  ...{ leftReach: 0.9, leftAhead: 2, leftSide: 9, leftToe: 40 },
  ...{ rightReach: 0.76, rightAhead: 30, rightSide: 12, rightToe: 26 },
  own: 1,
};

/** Flat out on the air, face down: its arms drawn in, its legs trailing up behind it. */
export const FALLING: Stance = {
  ...STANDING,
  ...{ nod: -7, chestNod: -14, headNod: -38 },
  ...{ leftRaise: -30, leftOut: 34, leftTwist: 0, leftBend: 46, leftWrist: 0 },
  ...{ rightRaise: -24, rightOut: 38, rightTwist: 0, rightBend: 56, rightWrist: 0 },
  plant: 0,
  ...{ leftReach: 0.95, leftAhead: -8, leftSide: -1, leftToe: 58 },
  ...{ rightReach: 0.88, rightAhead: -15, rightSide: -1, rightToe: 54 },
  own: 1,
};

/** A dive, breast first into the burning air: its face to where it is going, its arms laid back along it, its legs together. */
export const PLUNGING: Stance = {
  ...STANDING,
  ...{ nod: -4, chestNod: -10, headNod: -46 },
  ...{ leftRaise: -54, leftOut: 20, leftTwist: 0, leftBend: 14, leftWrist: 0 },
  ...{ rightRaise: -48, rightOut: 25, rightTwist: 0, rightBend: 22, rightWrist: 0 },
  plant: 0,
  ...{ leftReach: 0.97, leftAhead: -6, leftSide: -3, leftToe: 66 },
  ...{ rightReach: 0.92, rightAhead: -13, rightSide: -3, rightToe: 62 },
  own: 1,
};

/** Drawn up to turn over: its knees to its chest, its arms wide. */
export const TUCKED: Stance = {
  ...STANDING,
  ...{ nod: 12, chestNod: 24, headNod: 8 },
  ...{ leftRaise: 14, leftOut: 58, leftTwist: 0, leftBend: 44, leftWrist: 0 },
  ...{ rightRaise: -4, rightOut: 64, rightTwist: 0, rightBend: 36, rightWrist: 0 },
  plant: 0,
  ...{ leftReach: 0.66, leftAhead: 56, leftSide: 13, leftToe: 22 },
  ...{ rightReach: 0.74, rightAhead: 34, rightSide: 15, rightToe: 30 },
  own: 1,
};

/** Feet first: the air has its arms up and wide, one leg is ahead and the other bent back, and its face is to the ground. */
export const DROPPING: Stance = {
  ...STANDING,
  ...{ nod: 6, chestNod: 17, headNod: 30 },
  ...{ leftRaise: -8, leftOut: 84, leftTwist: 0, leftBend: 52, leftWrist: 0 },
  ...{ rightRaise: 6, rightOut: 96, rightTwist: 0, rightBend: 38, rightWrist: 0 },
  plant: 0,
  ...{ leftReach: 0.84, leftAhead: 38, leftSide: 11, leftToe: 10 },
  ...{ rightReach: 0.74, rightAhead: -6, rightSide: 15, rightToe: 34 },
  own: 1,
};

/** Its fire takes its weight: its legs are pushed up into it, and its arms thrown out and down. */
export const BRAKING: Stance = {
  ...STANDING,
  ...{ nod: 12, chestNod: 26, headNod: 22 },
  ...{ leftRaise: -20, leftOut: 34, leftTwist: 0, leftBend: 66, leftWrist: 0 },
  ...{ rightRaise: -28, rightOut: 40, rightTwist: 0, rightBend: 58, rightWrist: 0 },
  plant: 0,
  ...{ leftReach: 0.7, leftAhead: 34, leftSide: 17, leftToe: -6 },
  ...{ rightReach: 0.66, rightAhead: 18, rightSide: 20, rightToe: 2 },
  own: 1,
};

const KEYS = Object.keys(STANDING) as (keyof Stance)[];
/** Writes the stance that is `share` of the way from one to another, and gives it back. */
export function mixStance(out: Stance, from: Stance, to: Stance, share: number): Stance {
  for (const key of KEYS) out[key] = mix(from[key], to[key], share);
  return out;
}

/** Which of a body's turns go first when it changes how it holds itself, and which last: its head and chest lead, its legs follow. */
const LATE: Readonly<Record<keyof Stance, number>> = Object.fromEntries(
  KEYS.map((key) => {
    if (/^(head|chest)/.test(key)) return [key, 0];
    if (/(Raise|Out|Twist)$/.test(key)) return [key, 0.35];
    if (/(Bend|Wrist)$/.test(key)) return [key, 0.55];
    if (/(Ahead|Side|Reach)$/.test(key)) return [key, 0.75];
    return [key, /Toe$/.test(key) ? 1 : 0.4];
  }),
) as Record<keyof Stance, number>;
/** How much of the time of such a change its last part waits. */
const WAITS = 0.45;

/** The same, but one part after another: `share` is of the time it takes, and each part starts and ends softly. */
export function flowStance(
  out: Stance,
  from: Stance,
  to: Stance,
  share: number,
  legsFirst = false,
): Stance {
  for (const key of KEYS) {
    const late = legsFirst ? 1 - LATE[key] : LATE[key];
    out[key] = mix(from[key], to[key], smooth((share - late * WAITS) / (1 - WAITS)));
  }
  return out;
}
