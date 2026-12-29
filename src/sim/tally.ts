import type { ArmSlot } from './weapon';

/**
 * Running counts of what has happened in the world, for the game's sound
 * (task 10). They only ever go up, and a room reset does not clear them, so
 * the game can tell what happened between two frames however many steps ran
 * in between. Nothing in the simulation reads them.
 */
export interface Tally {
  /** Volleys your arms have fired, both arms together. */
  shots: number;
  /** Volleys each arm has fired, so each can sound like its own weapon. */
  armShots: Record<ArmSlot, number>;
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
  /** Hits that took one of your parts offline. */
  partsLost: number;
  /** Parts fitted at the refit screen, counted as each one finishes sliding on. */
  partsFitted: number;
  /** Doors you have gone through, in a run. */
  doorsOpened: number;
  /** Fights that have begun: the moment their doors lock. */
  fightsBegun: number;
  /** Rooms whose fight you have won: the moment their doors open. */
  roomsCleared: number;
  /** Times a salvage bay's bench has repaired you. */
  repairs: number;
  /** Rides on a lift, the one that wins the run included. */
  liftRides: number;
}

export function createTally(): Tally {
  return {
    shots: 0,
    armShots: { leftArm: 0, rightArm: 0 },
    enemyVolleys: 0,
    enemyHits: 0,
    kills: 0,
    playerHits: 0,
    pulses: 0,
    partsLost: 0,
    partsFitted: 0,
    doorsOpened: 0,
    fightsBegun: 0,
    roomsCleared: 0,
    repairs: 0,
    liftRides: 0,
  };
}
