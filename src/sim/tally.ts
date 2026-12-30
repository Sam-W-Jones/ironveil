import type { ArmSlot } from './weapon';

/**
 * Running counts of what has happened in the world, for the game's sound
 * (task 10). They only ever go up, and a room reset does not clear them, so
 * the game can tell what happened between two frames however many steps ran
 * in between. Nothing in the simulation reads them.
 */
export interface Tally {
  /** Volleys your arms have fired, and sweeps they have begun, both arms together. */
  shots: number;
  /** The same for each arm, and the bullets its shield has stopped, so each can sound like its own weapon. */
  armShots: Record<ArmSlot, number>;
  /** Volleys enemies have fired. A three-shot burst is three. */
  enemyVolleys: number;
  /** Hits on enemies, by your bullets, shells, blades and vents, the killing ones included. */
  enemyHits: number;
  /** Enemies you killed. */
  kills: number;
  /** Hits on you, by bullet, shell or touch. One your aegis took is not one. */
  playerHits: number;
  /** Your bullets that an enemy's plate stopped. */
  plateHits: number;
  /** Lobbed shells of either side that have landed, and a boss's stamps. */
  shellLandings: number;
  /** Warnings enemies have begun to show before an attack. */
  warnings: number;
  /** Charges enemies have set off on. */
  charges: number;
  /** Enemies called in by others. */
  summons: number;
  /** New phases bosses have begun, not counting their first. */
  bossPhases: number;
  /** Pulses your back part has fired. */
  pulses: number;
  /** Vents your back part has let out. */
  vents: number;
  /** Times your back part has raised its aegis... */
  aegisRaised: number;
  /** ...and times a hit broke it. */
  aegisBroken: number;
  /** Sweeps your blades have begun... */
  sweeps: number;
  /** ...and the enemy bullets they destroyed. */
  cuts: number;
  /** Enemy bullets your shields have stopped. */
  blocks: number;
  /** Dashes you have begun. */
  dashes: number;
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
    plateHits: 0,
    shellLandings: 0,
    warnings: 0,
    charges: 0,
    summons: 0,
    bossPhases: 0,
    pulses: 0,
    vents: 0,
    aegisRaised: 0,
    aegisBroken: 0,
    sweeps: 0,
    cuts: 0,
    blocks: 0,
    dashes: 0,
    partsLost: 0,
    partsFitted: 0,
    doorsOpened: 0,
    fightsBegun: 0,
    roomsCleared: 0,
    repairs: 0,
    liftRides: 0,
  };
}
