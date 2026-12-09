/**
 * Running counts of what has happened in the world, for the game's sound
 * (task 10). They only ever go up, and a room reset does not clear them, so
 * the game can tell what happened between two frames however many steps ran
 * in between. Nothing in the simulation reads them.
 */
export interface Tally {
  /** Volleys your gun has fired. */
  shots: number;
  /** Volleys enemies have fired. A three-shot burst is three. */
  enemyVolleys: number;
  /** Your bullets that hit an enemy, the killing ones included. */
  enemyHits: number;
  /** Enemies your bullets killed. */
  kills: number;
  /** Hits on you, by bullet or by touch. */
  playerHits: number;
  /** Pulses your back part has fired. */
  pulses: number;
}

export function createTally(): Tally {
  return { shots: 0, enemyVolleys: 0, enemyHits: 0, kills: 0, playerHits: 0, pulses: 0 };
}
