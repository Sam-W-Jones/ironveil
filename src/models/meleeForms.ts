import { grapple, pileDriver } from './forms/meleeStruck';
import { ripSaw, shockMaul, wreckingBall } from './forms/meleeSwung';
import { rushPack } from './forms/rushPack';
import type { Entry } from './partForms';

/** The melee arms of Phase 12 and the pack that goes with them, as partForms.ts lists the rest. */
export const MELEE_IDS = [
  'wrecking-ball',
  'rip-saw',
  'pile-driver',
  'grapple',
  'shock-maul',
  'rush-pack',
] as const;

export const MELEE_ENTRIES: Readonly<Record<(typeof MELEE_IDS)[number], Entry>> = {
  'wrecking-ball': {
    name: 'Wrecking Ball',
    mount: 'leftGrip',
    slot: 'wpL',
    tier: 0,
    form: wreckingBall,
    moving: ['load'],
    carry: { droop: 0.3, reach: 3.4 },
  },
  'rip-saw': {
    name: 'Rip Saw',
    mount: 'leftGrip',
    slot: 'wpL',
    tier: 1,
    form: ripSaw,
    moving: ['spin'],
    carry: { droop: 0.36, reach: 3.2 },
    display: { tilt: 0.5 },
  },
  'pile-driver': {
    name: 'Pile Driver',
    mount: 'rightGrip',
    slot: 'wpR',
    tier: 1,
    form: pileDriver,
    moving: ['aim', 'recoil'],
    carry: { droop: 0.36, reach: 3.6 },
  },
  grapple: {
    name: 'Grapple',
    mount: 'rightGrip',
    slot: 'wpR',
    tier: 2,
    form: grapple,
    moving: ['load'],
    carry: { droop: 0.36, reach: 3 },
  },
  'shock-maul': {
    name: 'Shock Maul',
    mount: 'rightGrip',
    slot: 'wpR',
    tier: 2,
    form: shockMaul,
    carry: { droop: 0.2, reach: 4.2 },
  },
  'rush-pack': {
    name: 'Rush Pack',
    mount: 'back',
    slot: 'back',
    tier: 1,
    form: rushPack,
  },
};
