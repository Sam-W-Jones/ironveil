import { num } from './spec';

/**
 * The tuning of parts that no one part owns. tuning.ts takes these in, so
 * they show in the debug panel with the rest. Each part's own numbers are in
 * src/data/parts.json, and what a run pays is in src/data/loot.json.
 */
export const partSpec = {
  /** Rules for every part that has them. */
  parts: {
    /** An arm that spins up starts at this share of its full fire rate... */
    spinStartShare: num(0.25, 0.05, 1, 0.05, ''),
    /** ...and takes this long to come to rest from its full spin. */
    spinDownMs: num(700, 0, 3000, 50, 'ms'),
    /** With a dash charge left, the next dash can start this long after the last one ends. */
    dashGapMs: num(30, 0, 500, 10, 'ms'),
  },
  /** Enemy bullets that a part has made yours: see turned.ts. */
  turned: {
    /** What one does to an enemy, for each pip it would have taken from you. */
    damage: num(4, 1, 30, 1, ''),
    /** It flies this many times as fast as it did... */
    speedScale: num(2, 0.5, 5, 0.25, '×'),
    /** ...and at least this fast, so that one that lay still flies too. */
    minSpeed: num(300, 0, 1000, 10, 'px/s'),
  },
  /** Drones that are more than a drone on a shoulder: see drones.ts. */
  drones: {
    /** The second drone of a pair hovers this far to the other side of the mech, clear of its shoulder. */
    pairSide: num(38, 0, 60, 1, 'px'),
    /** A drone sent out flies toward where you aim this fast. */
    speed: num(7, 1, 30, 0.5, 'px/step'),
  },
  /** Pushes, as from an arm's kick or the end of a dash: see shove.ts. */
  shove: {
    /** The share of what is left of a push that each step takes. 1 is all in one jump. */
    share: num(0.25, 0.05, 1, 0.05, ''),
  },
  /** How a run picks its parts. */
  loot: {
    /** A part you have fitted, or that lies in the room, is this many times as likely as another. */
    repeatShare: num(0.5, 0, 1, 0.05, ''),
    /** The chance that a military part from loot has a modifier. Civil and Veil-touched parts never do. */
    modMilitary: num(0.25, 0, 1, 0.05, ''),
    /** The same for a prototype part. */
    modPrototype: num(0.5, 0, 1, 0.05, ''),
    /** A strange part is this many times as likely as another Veil-touched one, once a pick has come to that tier. */
    strangeShare: num(0.6, 0, 2, 0.05, ''),
  },
};

/** What an offline part can still do, for the kinds of arm that tuning.ts does not list. */
export const offlinePartSpec = {
  /** An offline shield covers this share of its arc. */
  shieldArcShare: num(0.5, 0, 1, 0.05, ''),
};
