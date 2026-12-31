/**
 * The parts that are still to get both their upgrades in src/data/upgrades. Take
 * a part off once it has its two. With none left, every part must have them.
 */
export const STILL_LACKING: readonly string[] = [
  // Cores.
  'fission-core',
  'overclocked-core',
  'cold-core',
  'bastion-core',
  'skirmish-core',

  // Legs.
  'biped-legs',
  'hover-legs',
  'siege-legs',
  'sprint-legs',
  'quad-legs',
  'crawler-legs',

  // Arms.
  'scattergun',
  'beam-cutter',
  'charge-lance',
  'rotary-cannon',

  // More arms.
  'missile-pod',
  'siege-mortar',
  'arc-blade',
  'bulwark-shield',
  'spotter-drone',

  // Heads.
  'scanner',
  'tracker',
  'prospector',
  'coolant-head',

  // Backs.
  'pulse',
  'vector-jets',
  'razor-fins',
  'aegis-projector',
];
