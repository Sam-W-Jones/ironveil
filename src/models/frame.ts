import type { Point } from './hull';
import { condorHead, kestrelHead, swiftHead } from './forms/head';
import type { LegJets } from './forms/legJets';
import type { ShinStyle } from './forms/legs';
import { condorPauldron, kestrelPauldron, swiftPauldron } from './forms/pauldron';
import { condorTorso, kestrelTorso, swiftTorso } from './forms/torso';
import type { Kit } from './kit';

/**
 * The bodies a mech can have. A family is a whole frame that was drawn
 * together: Swift is light, Kestrel medium and Condor heavy. In the game its
 * core, its legs and its head are separate parts, and any core stands on any
 * legs under any head, so each holds only its own measurements.
 */
export const FRAME_FAMILIES = ['swift', 'kestrel', 'condor'] as const;

export type FrameFamily = (typeof FRAME_FAMILIES)[number];

/** The lower bodies that are not a pair of legs. */
export type UnderId = 'quad' | 'six' | 'tracks';

/** Which family each part of one mech's body comes from. */
export interface BodyChoice {
  readonly core: FrameFamily;
  readonly legs: FrameFamily;
  readonly head: FrameFamily;
  /** What its two legs fly on, if not on what their family usually does. */
  readonly jets?: LegJets;
  /** What it stands on in place of two legs, if it does: see `Mech`. */
  readonly under?: UnderId;
  /** Leaves the head out, for a part that stands in its place: see `Mech`. */
  readonly headless?: boolean;
}

/** A core: the torso, the pauldrons and the arms. Lengths are in model units, from the waist up. */
export interface TorsoSpec {
  /** Lettered on both pauldrons. */
  readonly number: string;
  readonly build: (kit: Kit) => void;
  /** How much wider than drawn the torso is. */
  readonly width: number;
  readonly pauldron: (kit: Kit, number: string) => void;
  readonly pauldronScale: number;
  /** The shoulder joints: how far out and how high. */
  readonly shoulder: readonly [x: number, y: number];
  /** How high the neck is. */
  readonly neck: number;
  readonly upperArm: number;
  readonly foreArm: number;
  /** How thick the arms are, 1 being as drawn. */
  readonly limb: number;
  /** Whether the forearms carry a plate outside. */
  readonly guarded: boolean;
  /** How far the arms hang out from the body, in radians. */
  readonly splay: number;
  /** Where a back part goes, from the waist. */
  readonly back: Point;
  /** Where a shoulder part stands, from the shoulder joint, on the mech's left. */
  readonly shoulderMount: Point;
}

/** Legs: the pelvis, the thighs, the shins and the feet. */
export interface LegsSpec {
  /** Lettered on the left thigh. */
  readonly number: string;
  /** How high the pelvis is while the mech stands. */
  readonly pelvis: number;
  /** How far above the pelvis the core stands. */
  readonly waist: number;
  /** The hip joints, from the pelvis: how far out and how high. */
  readonly hip: readonly [x: number, y: number];
  readonly thigh: number;
  readonly shin: number;
  /** How high the ankle is over the sole. */
  readonly ankle: number;
  /** Where the feet stand: how far out, and how far forward the left and the right one are. */
  readonly stance: readonly [x: number, left: number, right: number];
  /** Which way the knees bend: 1 forward, -1 backward. */
  readonly knee: 1 | -1;
  /** How far the toes point outward, in radians. */
  readonly toeOut: number;
  /** How much wider than drawn the pelvis is. */
  readonly width: number;
  /** How thick the legs are, 1 being as drawn. */
  readonly girth: number;
  readonly shinStyle: ShinStyle;
  /** What they fly on. */
  readonly jets: LegJets;
  /** How wide and how long the feet are, 1 being as drawn. */
  readonly foot: readonly [x: number, z: number];
  /** Whether each foot has a claw in front. */
  readonly spurred: boolean;
}

export interface HeadSpec {
  readonly build: (kit: Kit) => void;
}

export interface FrameSpec {
  /** Added to the seed of every piece, so no two families share their panel lines. */
  readonly seed: number;
  /** How fine its occlusion is, in model units: the bulkier the frame, the coarser. */
  readonly cell: number;
  readonly torso: TorsoSpec;
  readonly legs: LegsSpec;
  readonly head: HeadSpec;
}

/** Every family's measurements. The Kestrel stands about ten units tall. */
export const FRAMES: Readonly<Record<FrameFamily, FrameSpec>> = {
  swift: {
    seed: 0,
    cell: 0.1,
    torso: {
      number: '03',
      build: swiftTorso,
      width: 1,
      pauldron: swiftPauldron,
      pauldronScale: 1,
      shoulder: [1.22, 1.72],
      neck: 2.3,
      upperArm: 1.6,
      foreArm: 1.6,
      limb: 0.74,
      guarded: false,
      splay: 0.2,
      back: [0, 1.55, -0.82],
      shoulderMount: [0.72, 0.62, 0],
    },
    legs: {
      number: '03',
      pelvis: 5.25,
      waist: 0.62,
      hip: [0.62, -0.25],
      thigh: 2.35,
      shin: 2.85,
      ankle: 0.92,
      stance: [1.12, 0.25, 0.1],
      knee: -1,
      toeOut: 0.12,
      width: 0.74,
      girth: 0.72,
      shinStyle: 'reversed',
      jets: 'needle',
      foot: [0.76, 0.86],
      spurred: true,
    },
    head: { build: swiftHead },
  },
  kestrel: {
    seed: 50,
    cell: 0.11,
    torso: {
      number: '06',
      build: kestrelTorso,
      width: 1.13,
      pauldron: kestrelPauldron,
      pauldronScale: 1.08,
      shoulder: [2, 1.98],
      neck: 2.42,
      upperArm: 1.65,
      foreArm: 1.6,
      limb: 1.14,
      guarded: false,
      splay: 0.2,
      back: [0, 1.75, -1.18],
      shoulderMount: [0.48, 1.02, 0],
    },
    legs: {
      number: '06',
      pelvis: 5.45,
      waist: 0.74,
      hip: [0.94, -0.3],
      thigh: 2.35,
      shin: 2.4,
      ankle: 0.8,
      stance: [1.88, 0.4, -0.4],
      knee: 1,
      toeOut: 0.24,
      width: 1.12,
      girth: 1.16,
      shinStyle: 'capped',
      jets: 'bell',
      foot: [1.12, 1.06],
      spurred: false,
    },
    head: { build: kestrelHead },
  },
  condor: {
    seed: 100,
    cell: 0.13,
    torso: {
      number: '09',
      build: condorTorso,
      width: 1,
      pauldron: condorPauldron,
      pauldronScale: 1,
      shoulder: [2.42, 2.1],
      neck: 2.35,
      upperArm: 1.75,
      foreArm: 1.7,
      limb: 1.3,
      guarded: true,
      splay: 0.13,
      back: [0, 1.8, -1.4],
      shoulderMount: [0.62, 1.22, 0],
    },
    legs: {
      number: '09',
      pelvis: 4.95,
      waist: 0.72,
      hip: [1.1, -0.3],
      thigh: 2,
      shin: 2.1,
      ankle: 1,
      stance: [2, 0.3, -0.25],
      knee: 1,
      toeOut: 0.2,
      width: 1.32,
      girth: 1.34,
      shinStyle: 'plated',
      jets: 'bell',
      foot: [1.3, 1.16],
      spurred: false,
    },
    head: { build: condorHead },
  },
};

/** How much larger than drawn a hand is: it follows the arm's bulk, but not all the way. */
export const handScale = (torso: TorsoSpec): number => 1 + (torso.limb - 1) * 0.7;
