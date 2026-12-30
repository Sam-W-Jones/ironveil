import * as z from 'zod';

/**
 * What the back parts of Phase 12 have, and what the upgrades of the older
 * ones add to them. partSchemas.ts puts each together with what every one has.
 */

const ms = z.number().positive();
const px = z.number().positive();
const does = z.boolean().default(false);
const patternId = z.string().min(1);

/** Fields only an upgrade sets, for each of the older back parts, and what a coupling sets on one. */
export const backUpgrades = {
  pulse: {
    /** The ring stays where it was made this long, and goes on clearing. */
    staysMs: ms.optional(),
  },
  jets: {
    /** Your arms fire by themselves through a dash, at this many times their rate. */
    strafe: z.number().min(1).optional(),
    /** Q lifts you off the floor for this long. Nothing reaches you there, nor you it. */
    updraft: z.strictObject({ ms, cooldownMs: z.number().min(0) }).optional(),
  },
  vent: {
    /** The heat flies out as bullets of this pattern: `most` of them from full heat, less heat its share. */
    blades: z.strictObject({ patternId, most: z.int().min(1) }).optional(),
    /** It drags the enemies within this many pixels toward you for this long before it goes off. */
    drags: z.strictObject({ radius: px, ms }).optional(),
  },
  aegis: {
    /** The hit it takes hurts every enemy this near, and clears the bullets there. */
    riposte: z.strictObject({ radius: px, damage: z.int().min(1) }).optional(),
    /** It stays where it was raised, this wide. Nothing gets in, and your shots get out. */
    dome: z.strictObject({ radius: px }).optional(),
    /** Set by a coupling: the hit it takes sends these at whoever fired it. */
    reprisal: z.strictObject({ patternId, count: z.int().min(1) }).optional(),
  },
};

/** The back parts that work with a kind of arm. */
export const familyBacks = {
  /** Feeds missile arms, and reloads while you hold your fire. */
  rack: {
    behaviour: z.literal('rack'),
    /** How many missiles it holds, and how long an empty one takes to fill. */
    rounds: z.int().min(1),
    reloadMs: ms,
    /** While it has any, missile arms fire this many times as fast... */
    rate: z.number().min(1),
    /** ...for this share of the heat a volley. */
    heatShare: z.number().min(0).max(1),
    /** With no missile arm, it launches one of these at an enemy within `range`, this far apart. */
    lone: z.strictObject({ patternId, everyMs: ms, range: px }),
    /** Q launches all it holds: this many a step, fanned over this arc. */
    ripple: z.strictObject({ perStep: z.int().min(1), arcDeg: z.number().min(0) }).optional(),
    /** Every other missile hunts enemy bullets instead, and takes out this many. */
    decoys: z.strictObject({ eats: z.int().min(1), homing: z.number().positive() }).optional(),
  },
  /** Beam arms store their shots, and let them go as one beam. */
  bank: {
    behaviour: z.literal('bank'),
    /** How long the trigger must be held to fill it. */
    fullMs: ms,
    /** The beam does this many times the damage of the shots in it. */
    gain: z.number().min(1),
    /** What a shot heats the arm by as it goes into the bank, as a share of its own heat. */
    heatShare: z.number().min(0).max(1),
    /** Half the beam's width when it is full. Less makes a narrower one. */
    halfWidth: px,
    /** How long the beam lasts. It hurts each enemy once. */
    beamMs: ms,
    /** With no beam arm, your arms cool this many times as fast, and at once, while you hold your fire. */
    cooling: z.number().min(1),
    /** Held this long past full, the beam goes by itself, right round you, and your arms overheat. */
    overcharge: z.strictObject({ afterMs: ms, turnMs: ms }).optional(),
    /** The beam goes to every enemy in reach, a share to each. */
    split: does,
  },
  /** Two guns fire each other's rounds. */
  feed: {
    behaviour: z.literal('feed'),
    /** While heat locks one gun, the other fires for both. */
    handOver: does,
    /** They fire on one beat. Two hits on an enemy this close together count for this many. */
    sync: z.strictObject({ withinMs: ms, counts: z.number().min(2) }).optional(),
  },
  /** Drones fire what your other arm fires. */
  cradle: {
    behaviour: z.literal('cradle'),
    /** The small drone it carries. */
    drone: z.strictObject({
      patternId,
      fireRate: z.number().positive(),
      heatPerShot: z.number().min(0),
      range: px,
    }),
    /** A drone fires your other arm's rounds at this share of that arm's rate. */
    share: z.number().positive().max(1),
    /** While you hold your fire, drones fly this far ahead of you, and each eats a shot this often. */
    screen: z.strictObject({ ahead: px, reach: px, everyMs: ms }).optional(),
    /** Q sends each drone off as one of these. It takes this long to build another. */
    expend: z.strictObject({ patternId, rebuildMs: ms }).optional(),
  },
};
