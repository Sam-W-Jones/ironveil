import { borrowedHand, homecoming, orrery, sinkhole } from './forms/strangeArms';
import { exchange, oppositeNumber } from './forms/strangeBacks';
import type { Entry } from './partForms';

/** The strange arms and back parts of Phase 12, as partForms.ts lists the rest. The strange cores, legs and heads are worn over a body's own: see dress.ts. */
export const STRANGE_IDS = [
  'orrery',
  'homecoming',
  'sinkhole',
  'borrowed-hand',
  'opposite-number',
  'exchange',
] as const;

export const STRANGE_ENTRIES: Readonly<Record<(typeof STRANGE_IDS)[number], Entry>> = {
  orrery: {
    name: 'Orrery',
    mount: 'leftGrip',
    slot: 'wpL',
    tier: 1,
    form: orrery,
    moving: ['spin'],
    carry: { droop: 0.3, reach: 3.7 },
    display: { tilt: 0.62 },
  },
  homecoming: {
    name: 'Homecoming',
    mount: 'rightGrip',
    slot: 'wpR',
    tier: 1,
    form: homecoming,
    carry: { droop: 0.36, reach: 3.9 },
    display: { yaw: -0.85 },
  },
  sinkhole: {
    name: 'Sinkhole',
    mount: 'leftShoulder',
    slot: 'shL',
    tier: 2,
    form: sinkhole,
    moving: ['aim'],
    display: { tilt: 0.42 },
  },
  'borrowed-hand': {
    name: 'Borrowed Hand',
    mount: 'leftGrip',
    slot: 'wpL',
    tier: 0,
    form: borrowedHand,
    moving: ['float'],
    carry: { droop: 0.2, reach: 3.9 },
    display: { tilt: 0.5 },
  },
  'opposite-number': {
    name: 'Opposite Number',
    mount: 'back',
    slot: 'back',
    tier: 1,
    form: oppositeNumber,
  },
  exchange: {
    name: 'Exchange',
    mount: 'back',
    slot: 'back',
    tier: 0,
    form: exchange,
    moving: ['spin'],
  },
};
