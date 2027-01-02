import { perSlot, type GearSlot } from './slots';
import { createStrangeTally, type StrangeTally } from './strangeTally';

/**
 * Running counts of what has happened in the world, for the game's sound
 * (task 10) and the codex (src/save). They only ever go up, and a room reset does not clear them, so
 * the game can tell what happened between two frames however many steps ran
 * in between. Nothing in the simulation reads them.
 */
export interface Tally {
  /** Volleys your arms have fired, and sweeps they have begun, every arm together. */
  shots: number;
  /** The same for each arm, and the bullets its shield has stopped, so each can sound like its own weapon. */
  armShots: Record<GearSlot, number>;
  /** How often each slow arm has come ready again. */
  readonly armsReady: Record<GearSlot, number>;
  /** Presses of the trigger that came to nothing: every arm locked, or too far from ready to keep them. */
  dryPresses: number;
  /** Volleys of yours that have been fired again, by an arm with an echo. Not counted in `shots`. */
  echoes: number;
  /** Volleys enemies have fired. A three-shot burst is three. The phantoms among them are not counted. */
  enemyVolleys: number;
  /** Hits on enemies, by your bullets, shells, blades and vents, the killing ones included. */
  enemyHits: number;
  /** Enemies you killed. */
  kills: number;
  /** The same by type, under each one's id: only those you have killed one of. */
  killsOf: Record<string, number>;
  /** Hits on you, by bullet, shell or touch. One your aegis took is not one. */
  playerHits: number;
  /** Enemy bullets that passed close by you and missed: see graze.ts. */
  grazes: number;
  /** Shots that hurt a crate without breaking it, and crates that broke: see crates.ts. */
  crateHits: number;
  crateBreaks: number;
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
  /** Bosses that have begun to come apart. */
  bossFalls: number;
  /** Pulses your back part has fired. */
  pulses: number;
  /** Vents your back part has let out. */
  vents: number;
  /** Times your back part has raised its aegis... */
  aegisRaised: number;
  /** ...and times a hit broke it. */
  aegisBroken: number;
  /** Times your back part has thrown you at an enemy, and times a kill has given that straight back. */
  rushes: number;
  rushesBack: number;
  /** Segments of guard your hits have made, and those that hits on you have broken: see guard.ts. */
  guardGained: number;
  guardBroken: number;
  /** Times your back part has slowed the enemies' bullets. */
  stills: number;
  /** Sweeps your blades have begun... */
  sweeps: number;
  /** ...and the enemy bullets they destroyed. */
  cuts: number;
  /** Blows of your pile drivers that landed, and enemies thrown against something solid. */
  pileHits: number;
  slams: number;
  /** Rings your mauls have brought down, and thrown weights that have burst. */
  maulLandings: number;
  /** How often a swung weight has flown out to where you aim. */
  ballThrows: number;
  ballBursts: number;
  /** Times a hook has caught on something, struck what it brought together, and let you fly on. */
  hookBites: number;
  hookStrikes: number;
  slings: number;
  /** Enemy bullets your shields have stopped, and enemies held before you. */
  blocks: number;
  /** Enemy bullets that have become yours, and those that bullets of yours have eaten. */
  turned: number;
  eaten: number;
  /** Enemies a painting arm has marked, enemy bullets barrels have ground away, and enemies a shield has rammed. */
  marks: number;
  ground: number;
  rams: number;
  /** Dashes you have begun, those that sprang off something included... */
  dashes: number;
  /** ...and those that ended in a blow. */
  dashLandings: number;
  /** Blows your core has struck, small rings it has shown for what it did, and sprays your parts have thrown. */
  blasts: number;
  rings: number;
  sprays: number;
  /** Armour pips and parts that heat past the limit has cost you, with a core that lets it. Not hits. */
  burns: number;
  /** Hits and burns that took one of your parts offline. */
  partsLost: number;
  /** Parts fitted at the refit screen, counted as each one finishes sliding on. */
  partsFitted: number;
  /** The same by part, under each one's id: only those you have fitted. */
  fitsOf: Record<string, number>;
  /** Parts stripped for scrap in the refit bay, and upgrades made there. */
  partsStripped: number;
  partsUpgraded: number;
  /** Doors you have gone through, in a run. */
  doorsOpened: number;
  /** Rooms whose doors have slammed on you, and pushes at a locked door. */
  doorSlams: number;
  doorKnocks: number;
  /** Fights that have begun: a moment after their doors lock. */
  fightsBegun: number;
  /** Rooms whose fight you have won: the moment their doors open. */
  roomsCleared: number;
  /** Times a salvage bay's bench has repaired you. */
  repairs: number;
  /** Rides on a lift, the one that wins the run included. */
  liftRides: number;
  /** What the strange parts of Phase 12 have done. */
  readonly strange: StrangeTally;
  /** What the heads, back parts and couplings of Phase 12 have done, by what it was: see gear.ts. */
  moments: Record<string, number>;
  /** The couplings your parts have made, by id, and in how many builds of the run. */
  couplingsOf: Record<string, number>;
}

export function createTally(): Tally {
  return {
    shots: 0,
    armShots: perSlot(() => 0),
    armsReady: perSlot(() => 0),
    dryPresses: 0,
    echoes: 0,
    enemyVolleys: 0,
    enemyHits: 0,
    kills: 0,
    killsOf: {},
    playerHits: 0,
    grazes: 0,
    crateHits: 0,
    crateBreaks: 0,
    plateHits: 0,
    shellLandings: 0,
    warnings: 0,
    charges: 0,
    summons: 0,
    bossPhases: 0,
    bossFalls: 0,
    pulses: 0,
    vents: 0,
    aegisRaised: 0,
    aegisBroken: 0,
    rushes: 0,
    rushesBack: 0,
    guardGained: 0,
    guardBroken: 0,
    stills: 0,
    sweeps: 0,
    cuts: 0,
    pileHits: 0,
    slams: 0,
    maulLandings: 0,
    ballThrows: 0,
    ballBursts: 0,
    hookBites: 0,
    hookStrikes: 0,
    slings: 0,
    blocks: 0,
    turned: 0,
    eaten: 0,
    marks: 0,
    ground: 0,
    rams: 0,
    dashes: 0,
    dashLandings: 0,
    blasts: 0,
    rings: 0,
    sprays: 0,
    burns: 0,
    partsLost: 0,
    partsFitted: 0,
    fitsOf: {},
    partsStripped: 0,
    partsUpgraded: 0,
    doorsOpened: 0,
    doorSlams: 0,
    doorKnocks: 0,
    fightsBegun: 0,
    roomsCleared: 0,
    repairs: 0,
    liftRides: 0,
    strange: createStrangeTally(),
    moments: {},
    couplingsOf: {},
  };
}

/** Adds one to a count kept by id. */
export function countOne(counts: Record<string, number>, id: string): void {
  counts[id] = (counts[id] ?? 0) + 1;
}
