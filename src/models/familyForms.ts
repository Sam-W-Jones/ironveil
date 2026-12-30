import { capacitorBank, crossFeed, droneCradle, missileRack } from './forms/familyBacks';
import { fireDirector, laserSight, nearSight, pyrometer } from './forms/familyHeads';
import type { Entry } from './partForms';

/** The heads and back parts that work with a kind of arm (Phase 12), as partForms.ts lists the rest. */
export const FAMILY_IDS = [
  'laser-sight',
  'fire-director',
  'near-sight',
  'pyrometer',
  'missile-rack',
  'capacitor-bank',
  'cross-feed',
  'drone-cradle',
] as const;

/** A head is seen from the front and a little from the side it is longest on. */
const head = { mount: 'head', slot: 'shR', display: { tilt: 0.14, yaw: -0.75 } } as const;
const back = { mount: 'back', slot: 'back' } as const;

export const FAMILY_ENTRIES: Readonly<Record<(typeof FAMILY_IDS)[number], Entry>> = {
  'laser-sight': { ...head, name: 'Laser Sight', tier: 1, form: laserSight },
  'fire-director': {
    ...{ ...head, name: 'Fire Director', tier: 2, form: fireDirector },
    ...{ moving: ['spin'], display: { yaw: -0.4 } },
  },
  'near-sight': { ...head, name: 'Near Sight', tier: 0, form: nearSight },
  pyrometer: { ...head, name: 'Pyrometer', tier: 1, form: pyrometer },
  'missile-rack': {
    ...{ ...back, name: 'Missile Rack', tier: 1, form: missileRack },
    // Its cells are in front, unlike the nozzles of the rest.
    display: { yaw: -0.6, tilt: 0.2 },
  },
  'capacitor-bank': { ...back, name: 'Capacitor Bank', tier: 2, form: capacitorBank },
  'cross-feed': { ...back, name: 'Cross Feed', tier: 1, form: crossFeed },
  'drone-cradle': {
    ...{ ...back, name: 'Drone Cradle', tier: 2, form: droneCradle, moving: ['float'] },
  },
};
