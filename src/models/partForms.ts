import { arcBlade, bulwarkShield, plasmaCaster } from './forms/weaponLeft';
import { needleCarbine, railRifle, rotaryCannon } from './forms/weaponRight';
import { atlasBoosters, razorFins, vectorJets } from './forms/back';
import { aegisProjector, flakBattery, spotterDrone } from './forms/shoulderLeft';
import { grapple, pileDriver } from './forms/meleeStruck';
import { ripSaw, shockMaul, wreckingBall } from './forms/meleeSwung';
import { rushPack } from './forms/rushPack';
import { missilePod, sensorMast, siegeMortar } from './forms/shoulderRight';
import { borrowedHand, homecoming, orrery, sinkhole } from './forms/strangeArms';
import { exchange, oppositeNumber } from './forms/strangeBacks';
import { referenceSeeds, type PartForm, type PartModel, type SubName } from './part';
import type { Mount } from './skeleton';

/** The reference's fifteen parts, in the order of its slots and tiers, and then those made since, the strange ones last. */
export const PART_IDS = [
  'razor-fins',
  'vector-jets',
  'atlas-boosters',
  'spotter-drone',
  'aegis-projector',
  'flak-battery',
  'sensor-mast',
  'missile-pod',
  'siege-mortar',
  'arc-blade',
  'plasma-caster',
  'bulwark-shield',
  'needle-carbine',
  'rail-rifle',
  'rotary-cannon',
  'wrecking-ball',
  'rip-saw',
  'pile-driver',
  'grapple',
  'shock-maul',
  'rush-pack',
  'orrery',
  'homecoming',
  'sinkhole',
  'borrowed-hand',
  'opposite-number',
  'exchange',
] as const;

export type PartId = (typeof PART_IDS)[number];

/** How a held part hangs from the arm. Only weapons have it. */
export interface Carry {
  /**
   * The reference's `DL`: how far the part tips out of line with the
   * forearm. Give it to the arm's `droop`.
   */
  readonly droop: number;
  /**
   * The reference's `TIP`: the length the arm is bent for, from the elbow's
   * height down to the weapon's tip. Give it to `MechRig.carryAngle` and the
   * answer to the arm's `carry`.
   */
  readonly reach: number;
  /** The arm's `roll`: 1 turns a hanging weapon inward, 0 keeps it straight, as for a shield. */
  readonly roll: number;
}

/**
 * How the reference shows a part in the close-up beside its panel. The part
 * sits in the middle of its own box, its pose is the tilt, turn and roll
 * below, and it sways about the turn by `DISPLAY_SWAY` radians.
 */
export interface DisplayPose {
  /** Tips it toward the viewer about x, in radians. */
  readonly tilt: number;
  /** Turns it about y, in radians: the view of it that shows the most. */
  readonly yaw: number;
  /** Rolls it about z, in radians, after the tilt. */
  readonly roll: number;
  /** Turns the part itself about x before all that, in radians: lays the shield flat. */
  readonly turn: number;
}

/** How far the close-up swings either side of its turn, in radians, once every 11.4 seconds. */
export const DISPLAY_SWAY = 0.35;

/** What the model's user needs of a part beside its shape. */
export interface PartInfo {
  /** The name on its panel. */
  readonly name: string;
  /** Where on a rig it is carried. */
  readonly mount: Mount;
  /** 0 light, 1 medium, 2 heavy. */
  readonly tier: 0 | 1 | 2;
  readonly model: PartModel;
  /** Present for weapons. */
  readonly carry?: Carry;
  /**
   * Where `part.root` goes on its mount when fitted, in model units. A
   * weapon that hangs well out of line is lifted so that its grip meets the
   * hand.
   */
  readonly fitted: readonly [x: number, y: number, z: number];
  /**
   * Where `part.root` floats, as a part on offer does, relative to its
   * mount. The reference also bobs one up and down by 0.045 at 1.9 rad/s.
   */
  readonly floating: readonly [x: number, y: number, z: number];
  readonly display: DisplayPose;
  /** The pieces `part.moving` holds, by name: see `animateParts` for how each moves. */
  readonly moving: readonly SubName[];
}

/** The reference's close-up poses. A back part is seen from behind, where its nozzles are. */
const WEAPON_DISPLAY: DisplayPose = { tilt: 0.16, yaw: -1.22, roll: 0.1, turn: 0 };
const SHOULDER_DISPLAY: DisplayPose = { tilt: 0.12, yaw: -0.65, roll: 0, turn: 0 };
const DISPLAY: Readonly<Record<Mount, DisplayPose>> = {
  back: { tilt: 0.12, yaw: Math.PI - 0.55, roll: 0, turn: 0 },
  leftShoulder: SHOULDER_DISPLAY,
  rightShoulder: SHOULDER_DISPLAY,
  leftGrip: WEAPON_DISPLAY,
  rightGrip: WEAPON_DISPLAY,
  // Nothing is made for these two: see MOUNTS.
  neck: WEAPON_DISPLAY,
  rack: WEAPON_DISPLAY,
};

/** The reference's `OFF` for each mount: where a part on offer floats. */
const FLOATING: Readonly<Record<Mount, readonly [number, number, number]>> = {
  back: [0, 0.05, -0.55],
  leftShoulder: [0, 0.3, 0],
  rightShoulder: [0, 0.3, 0],
  leftGrip: [0, 0, 0],
  rightGrip: [0, 0, 0],
  neck: [0, 0, 0],
  rack: [0, 0, 0],
};

/** A weapon lifted so that a droopy one meets the hand: the reference does it above 0.3. */
const lifted = (droop: number): number => (droop > 0.3 ? 0.42 : 0);

interface Entry {
  readonly name: string;
  readonly mount: Mount;
  /** The reference's slot name, which seeds the part's panel lines. */
  readonly slot: 'back' | 'shL' | 'shR' | 'wpL' | 'wpR';
  readonly tier: 0 | 1 | 2;
  readonly form: PartForm;
  readonly moving?: readonly SubName[];
  readonly carry?: Omit<Carry, 'roll'>;
  readonly display?: Partial<DisplayPose>;
  readonly floating?: readonly [number, number, number];
}

function describe(entry: Entry): PartInfo {
  const { slot, tier, mount, carry } = entry;
  const floating = entry.floating ?? FLOATING[mount];
  return {
    name: entry.name,
    mount,
    tier,
    model: { seeds: referenceSeeds(slot, tier), form: entry.form },
    carry: carry && { ...carry, roll: carry.droop ? 1 : 0 },
    fitted: [0, carry ? lifted(carry.droop) : 0, 0],
    floating,
    display: { ...DISPLAY[mount], ...entry.display },
    moving: entry.moving ?? [],
  };
}

/**
 * Every part, by name. Each `model` is one object for good: the shape is
 * built once against it, so pass it to `Part` and never copy it.
 */
export const PART_FORMS: Readonly<Record<PartId, PartInfo>> = {
  'razor-fins': describe({
    name: 'Razor Fins',
    mount: 'back',
    slot: 'back',
    tier: 0,
    form: razorFins,
  }),
  'vector-jets': describe({
    name: 'Vector Jets',
    mount: 'back',
    slot: 'back',
    tier: 1,
    form: vectorJets,
  }),
  'atlas-boosters': describe({
    name: 'Atlas Boosters',
    mount: 'back',
    slot: 'back',
    tier: 2,
    form: atlasBoosters,
  }),
  'spotter-drone': describe({
    name: 'Spotter Drone',
    mount: 'leftShoulder',
    slot: 'shL',
    tier: 0,
    form: spotterDrone,
    moving: ['float'],
  }),
  'aegis-projector': describe({
    name: 'Aegis Projector',
    mount: 'leftShoulder',
    slot: 'shL',
    tier: 1,
    form: aegisProjector,
    moving: ['dish'],
  }),
  'flak-battery': describe({
    name: 'Flak Battery',
    mount: 'leftShoulder',
    slot: 'shL',
    tier: 2,
    form: flakBattery,
    moving: ['aim'],
    display: { yaw: -1.1 },
  }),
  'sensor-mast': describe({
    name: 'Sensor Mast',
    mount: 'rightShoulder',
    slot: 'shR',
    tier: 0,
    form: sensorMast,
    moving: ['spin'],
  }),
  'missile-pod': describe({
    name: 'Missile Pod',
    mount: 'rightShoulder',
    slot: 'shR',
    tier: 1,
    form: missilePod,
    moving: ['aim'],
  }),
  'siege-mortar': describe({
    name: 'Siege Mortar',
    mount: 'rightShoulder',
    slot: 'shR',
    tier: 2,
    form: siegeMortar,
    moving: ['aim', 'recoil'],
    display: { yaw: -1.1 },
  }),
  'arc-blade': describe({
    name: 'Arc Blade',
    mount: 'leftGrip',
    slot: 'wpL',
    tier: 0,
    form: arcBlade,
    carry: { droop: 0.2, reach: 5 },
  }),
  'plasma-caster': describe({
    name: 'Plasma Caster',
    mount: 'leftGrip',
    slot: 'wpL',
    tier: 1,
    form: plasmaCaster,
    carry: { droop: 0.36, reach: 3.2 },
  }),
  'bulwark-shield': describe({
    name: 'Bulwark Shield',
    mount: 'leftGrip',
    slot: 'wpL',
    tier: 2,
    form: bulwarkShield,
    carry: { droop: 0, reach: 2.6 },
    display: { yaw: -1.05, roll: 0, turn: Math.PI / 2 },
    floating: [0.3, 0, 0],
  }),
  'needle-carbine': describe({
    name: 'Needle Carbine',
    mount: 'rightGrip',
    slot: 'wpR',
    tier: 0,
    form: needleCarbine,
    carry: { droop: 0.36, reach: 2.6 },
  }),
  'rail-rifle': describe({
    name: 'Rail Rifle',
    mount: 'rightGrip',
    slot: 'wpR',
    tier: 1,
    form: railRifle,
    carry: { droop: 0.4, reach: 4.6 },
  }),
  'rotary-cannon': describe({
    name: 'Rotary Cannon',
    mount: 'rightGrip',
    slot: 'wpR',
    tier: 2,
    form: rotaryCannon,
    moving: ['barrels'],
    carry: { droop: 0.4, reach: 4.4 },
  }),
  'wrecking-ball': describe({
    name: 'Wrecking Ball',
    mount: 'leftGrip',
    slot: 'wpL',
    tier: 0,
    form: wreckingBall,
    moving: ['load'],
    carry: { droop: 0.3, reach: 3.4 },
  }),
  'rip-saw': describe({
    name: 'Rip Saw',
    mount: 'leftGrip',
    slot: 'wpL',
    tier: 1,
    form: ripSaw,
    moving: ['spin'],
    carry: { droop: 0.36, reach: 3.2 },
    display: { tilt: 0.5 },
  }),
  'pile-driver': describe({
    name: 'Pile Driver',
    mount: 'rightGrip',
    slot: 'wpR',
    tier: 1,
    form: pileDriver,
    moving: ['aim', 'recoil'],
    carry: { droop: 0.36, reach: 3.6 },
  }),
  grapple: describe({
    name: 'Grapple',
    mount: 'rightGrip',
    slot: 'wpR',
    tier: 2,
    form: grapple,
    moving: ['load'],
    carry: { droop: 0.36, reach: 3 },
  }),
  'shock-maul': describe({
    name: 'Shock Maul',
    mount: 'rightGrip',
    slot: 'wpR',
    tier: 2,
    form: shockMaul,
    carry: { droop: 0.2, reach: 4.2 },
  }),
  'rush-pack': describe({
    name: 'Rush Pack',
    mount: 'back',
    slot: 'back',
    tier: 1,
    form: rushPack,
  }),
  orrery: describe({
    name: 'Orrery',
    mount: 'leftGrip',
    slot: 'wpL',
    tier: 1,
    form: orrery,
    moving: ['spin'],
    carry: { droop: 0.3, reach: 3.7 },
    display: { tilt: 0.62 },
  }),
  homecoming: describe({
    name: 'Homecoming',
    mount: 'rightGrip',
    slot: 'wpR',
    tier: 1,
    form: homecoming,
    carry: { droop: 0.36, reach: 3.9 },
    display: { yaw: -0.85 },
  }),
  sinkhole: describe({
    name: 'Sinkhole',
    mount: 'leftShoulder',
    slot: 'shL',
    tier: 2,
    form: sinkhole,
    moving: ['aim'],
    display: { tilt: 0.42 },
  }),
  'borrowed-hand': describe({
    name: 'Borrowed Hand',
    mount: 'leftGrip',
    slot: 'wpL',
    tier: 0,
    form: borrowedHand,
    moving: ['float'],
    carry: { droop: 0.2, reach: 3.9 },
    display: { tilt: 0.5 },
  }),
  'opposite-number': describe({
    name: 'Opposite Number',
    mount: 'back',
    slot: 'back',
    tier: 1,
    form: oppositeNumber,
  }),
  exchange: describe({
    name: 'Exchange',
    mount: 'back',
    slot: 'back',
    tier: 0,
    form: exchange,
    moving: ['spin'],
  }),
};
