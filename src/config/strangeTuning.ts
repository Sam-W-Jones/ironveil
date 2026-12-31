import { num } from './spec';

/**
 * What the strange parts of Phase 12 have in common, or keep whichever part
 * they come from. tuning.ts takes these in, so they show in the debug panel
 * with the rest. Each part's own numbers are in src/data/parts.json, and how
 * often one turns up is `strangeShare` in partTuning.ts.
 */
export const strangeSpec = {
  strange: {
    /** A mech across the room that cover kept off its place goes back this much faster than you go. */
    doubleCatchUp: num(420, 0, 2000, 10, 'px/s'),
    /** How long a bullet a head has taken in is seen on its way there. */
    gulpMs: num(160, 0, 1000, 10, 'ms'),
    /** How long a bullet that a head turns to where you point, or to the enemy there, flies if it would fly for ever: or it would go round that place without end. */
    guideMs: num(3000, 100, 20000, 100, 'ms'),
    /** Under this share of its pace a room that goes by you is heard to stop, and over it to go on. */
    heldBelow: num(0.5, 0, 1, 0.05, ''),
  },
  /** An arm that is a hand of its own: see hands.ts. */
  strangeHand: {
    /** Where it hangs with nothing to do: this far ahead of you, and this far to its side. */
    restAhead: num(20, 0, 100, 1, 'px'),
    restAside: num(30, 0, 100, 1, 'px'),
    /** The share of the way back there it goes in each step. */
    restShare: num(0.16, 0.01, 1, 0.01, ''),
    /** How long it stays where it struck. */
    stayMs: num(180, 0, 1000, 10, 'ms'),
  },
  /** A point that draws things in: see sinks.ts. */
  strangeSink: {
    /** The share of the way round to it that each step turns a bullet in its reach... */
    bend: num(0.14, 0.01, 1, 0.01, ''),
    /** ...and brings it to this speed. */
    speed: num(230, 0, 1000, 10, 'px/s'),
    /** How near its middle one is taken in. */
    mouth: num(14, 1, 60, 1, 'px'),
  },
  /** How what they do is drawn, all in your bullets' colour, so that none of it looks like something to keep away from. */
  strangeLook: {
    /** How strongly the ring of a room held still shows round you. */
    heldRing: num(0.95, 0, 1, 0.05, ''),
    /** How strongly the reach of near misses that cool you shows: at no heat, and at full. */
    nearRing: num(0.25, 0, 1, 0.01, ''),
    nearRingHot: num(0.9, 0, 1, 0.01, ''),
    /** The mark a dash that folds leaves on the floor. */
    markRadius: num(26, 0, 100, 1, 'px'),
    /** How long the streaks behind you are at top speed. */
    streak: num(120, 0, 400, 5, 'px'),
    /** How strongly the ring that shots circle in shows. */
    orbitRing: num(0.45, 0, 1, 0.05, ''),
    /** How dark the middle of a point that draws things in is. */
    sinkDark: num(0.85, 0, 1, 0.05, ''),
    /** How long a line goes from each end of a change of places, a blow or a letting go. */
    burstMs: num(340, 0, 2000, 10, 'ms'),
    /** How much of your bullets' colour is in a mech across the room, so that which of the two is you is plain. */
    doubleTint: num(0.6, 0, 1, 0.05, ''),
    /** The same of a hand in the room, which is otherwise pale: a dark one is lost against a dark floor. */
    handTint: num(0.15, 0, 1, 0.05, ''),
    /** A hand of its own, against the size of the same one on the mech. */
    handScale: num(2.1, 0.5, 5, 0.05, ''),
    /** How high it hangs, and how high it goes before it comes down. */
    handHeight: num(34, 0, 200, 1, 'px'),
    handRise: num(70, 0, 300, 5, 'px'),
    /** How high it lies on what it has struck: over it, or what it struck would hide it. */
    handLies: num(26, 0, 200, 1, 'px'),
  },
};
