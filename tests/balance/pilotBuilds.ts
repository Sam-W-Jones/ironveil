import type { Build } from '../../src/sim/build';

/**
 * Builds to compare with each other, which no one starts with: guns against
 * melee arms on the same frame. Name them in PILOT_BUILDS, with PILOT_GEAR=fixed
 * so that they stay as they are.
 */
const on = (leftArm: string, rightArm: string, back: string): Build => ({
  core: 'fission-core',
  legs: 'biped-legs',
  head: null,
  ...{ leftArm, rightArm, back },
});

export const BUILDS: Readonly<Record<string, Build>> = {
  'guns-near': on('autocannon', 'scattergun', 'pulse'),
  'guns-far': on('rotary-cannon', 'charge-lance', 'pulse'),
  blades: on('arc-blade', 'arc-blade', 'pulse'),
  'ball-saw': on('wrecking-ball', 'rip-saw', 'rush-pack'),
  'pile-maul': on('pile-driver', 'shock-maul', 'rush-pack'),
  'hook-saw': on('grapple', 'rip-saw', 'pulse'),
  'blade-gun': on('arc-blade', 'autocannon', 'pulse'),
  'ball-gun': on('wrecking-ball', 'autocannon', 'pulse'),
};
