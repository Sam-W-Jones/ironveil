import * as z from 'zod';

/**
 * What the back parts of Phase 12 have, and what the upgrades of the older
 * ones add to them. backParts.ts puts each together with what every one has.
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
    /** How many missiles it holds, how long you have to hold your fire before it begins to fill, and how long an empty one takes after that. */
    rounds: z.int().min(1),
    restMs: ms,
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
  /** A share of every shot of your beam arms goes into it, and when it is full it fires by itself. */
  bank: {
    behaviour: z.literal('bank'),
    /** How long beam arms must fire to fill it. */
    fullMs: ms,
    /** The share of each shot that goes into it: the shot does that much less. */
    share: z.number().positive().max(1),
    /** Its beam does this many times what went into it. */
    gain: z.number().min(1),
    /** What a beam arm's shot heats it by with a bank, as a share of its own heat. */
    heatShare: z.number().min(0).max(1),
    /** How long it keeps what it holds once you stop firing. */
    keepMs: ms,
    /** Half the beam's width. */
    halfWidth: px,
    /** How long the beam lasts. It hurts each enemy once. */
    beamMs: ms,
    /** With no beam arm, your arms cool this many times as fast, and at once, while you hold your fire. */
    cooling: z.number().min(1),
    /** The beam goes right round you, in this long. */
    turnMs: ms.optional(),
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
