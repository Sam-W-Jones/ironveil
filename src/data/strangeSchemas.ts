import * as z from 'zod';
import { pairedExchange, pairedSink } from './pairSchemas';

/**
 * What only the strange parts of Phase 12 do: fields of a core, a pair of legs
 * or an arm, and what the heads and back parts of that kind add to theirs. The
 * schemas in partSchemas.ts and armSchemas.ts take these in. Each says what a
 * part does and nothing of which part it is, so any part may have one.
 */

/** A core's: near misses are what cools it. See graze.ts. */
export const coolsByGraze = z.strictObject({
  /** The heat each near miss takes off, on top of what one always does. */
  heat: z.number().min(0),
  /** A bullet counts as near this many times as far off as for anyone else. */
  reachScale: z.number().min(1),
  /** An overheat locks the arms this many times as long. */
  lockScale: z.number().min(1),
});

/** Legs': nothing slows them but walls. See drift.ts. */
export const driftOf = z.strictObject({
  /** The most speed they gather, in pixels a second. moveSpeed is only what they reach in `speedUpMs`. */
  topSpeed: z.number().positive(),
  /** How long a direction must be held to gather moveSpeed. */
  speedUpMs: z.number().positive(),
  /** What each dash adds to the speed you had. */
  dashAdds: z.number().min(0),
  /** What your shots, sweeps and blows do at a standstill, as a share of their damage... */
  slowShare: z.number().min(0).max(1),
  /** ...and at top speed. */
  fastShare: z.number().min(1),
  /** What running into an enemy does to it, and the share of topSpeed it takes. */
  ram: z.strictObject({
    damage: z.int().min(1),
    fromShare: z.number().min(0).max(1),
    /** How long before the same enemy can be hurt by it again. */
    everyMs: z.number().positive(),
  }),
});

/** A gun's: its shots circle you, and leave one by one. See orbits.ts. */
export const orbitOf = z.strictObject({
  /** How far from your centre the first of them circle, and how far apart the rings are. */
  radius: z.number().positive(),
  ringGap: z.number().positive(),
  /** How many circle in a ring before the next begins. */
  perRing: z.int().min(1),
  /** The most of them. With one more, the oldest flies. */
  most: z.int().min(1),
  /** Until there are as many, one shot in this many flies where you point, the first of them before any joins. */
  oneIn: z.int().min(1),
  /** How fast they go round, in pixels a second. */
  speed: z.number().positive(),
  /** One hurts the same enemy again this long after. */
  againMs: z.number().positive(),
  /** With the trigger free, one leaves this often until none is left. */
  goMs: z.number().positive(),
});

/** An arm that throws a point which draws in what is round it. See sinks.ts. */
export const sinkOf = z.strictObject({
  /** The farthest it is thrown. Cover and walls stop it. */
  range: z.number().positive(),
  /** How fast it flies there, in pixels a second. */
  speed: z.number().positive(),
  /** How far off it draws things in from... */
  radius: z.number().positive(),
  /** ...for how long... */
  holdMs: z.number().positive(),
  /** ...and how fast it moves an enemy, in pixels a second. A boss, and what never leaves its place, stays. */
  pull: z.number().min(0),
  /** The most bullets it holds. */
  holds: z.int().min(0),
  /** When it lets go: how far that reaches, what each enemy there loses, and how far it is thrown. */
  letGo: z.strictObject({
    radius: z.number().positive(),
    damage: z.int().min(0),
    shove: z.number().min(0),
  }),
  ...pairedSink,
});

/** An arm that is a hand of its own, and strikes at the aim point. See hands.ts. */
export const handOf = z.strictObject({
  /** What a blow reaches, round where it lands. */
  radius: z.number().positive(),
  damage: z.int().min(1),
  /** From the trigger to the blow. */
  landMs: z.number().positive(),
  /** How far it throws what it hits, away from you. */
  shove: z.number().min(0),
});

/** A head's: it takes in the bullets in front of you while the trigger is free. See intake.ts. */
export const intakeFields = {
  /** How far off it takes them in, and how wide an arc before you. */
  radius: z.number().positive(),
  arcDeg: z.number().positive().max(360),
  /** The most it holds. */
  holds: z.int().min(1),
  /** How many come back out a second, and how wide they scatter. */
  outPerSecond: z.number().positive(),
  scatterDeg: z.number().min(0).max(360),
};

/** A back part's: another mech across the room. See doubles.ts. */
export const oppositeFields = {
  /** What its shots and blows do, as a share of yours. */
  damageShare: z.number().positive().max(1),
};

/** A back part's: Q changes places with an enemy. See exchange.ts. */
export const exchangeFields = {
  /** How near the aim point an enemy's edge must be. */
  reachPx: z.number().positive(),
  /** How long nothing can hit you after. */
  graceMs: z.number().min(0),
  /** How long the enemy stands there after. */
  stunMs: z.number().min(0),
  /** From one use to the earliest next one. */
  cooldownMs: z.number().min(0),
  ...pairedExchange,
};
