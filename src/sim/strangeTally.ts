/** What the strange parts of Phase 12 have done, for the sound: counts that only go up, as the rest of the tally does. */
export interface StrangeTally {
  /** Enemies run into at speed. */
  rams: number;
  /** Near misses that cooled a core nothing else cools. */
  coolings: number;
  /** Dashes that went back to their mark. */
  folds: number;
  /** Times the shots that circled you were let go. */
  orbitsLetGo: number;
  /** Blows of a hand of its own. */
  blows: number;
  /** Points thrown that draw things in, and times one let go. */
  throws: number;
  letsGo: number;
  /** Enemy bullets a head has taken in, and those it gave back. */
  gulps: number;
  givesBack: number;
  /** Times you changed places with an enemy. */
  exchanges: number;
  /** Times the room all but stopped because you did, and times it went on. */
  holds: number;
  goesOn: number;
}

export const createStrangeTally = (): StrangeTally => ({
  ...{ rams: 0, coolings: 0, folds: 0, orbitsLetGo: 0, blows: 0, throws: 0, letsGo: 0 },
  ...{ gulps: 0, givesBack: 0, exchanges: 0, holds: 0, goesOn: 0 },
});
