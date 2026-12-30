import * as z from 'zod';

/**
 * The shapes of how an enemy moves and what it does to you, for enemies.json.
 * enemySchemas.ts puts them together into an enemy, and passes them on.
 */

const id = z.string().min(1);
/** A distance or a size, in pixels. */
const px = z.number().min(0);

/** How an enemy moves. Each kind has its own numbers. */
export const MoveDefSchema = z.discriminatedUnion('kind', [
  /** Walks to you until this close and in sight of you, and stops there. */
  z.strictObject({ kind: z.literal('chase'), range: px }),
  /**
   * Circles you at this distance. It turns back this often, all of a group
   * together, and whenever something is in its way.
   */
  z.strictObject({ kind: z.literal('orbit'), range: px, reverseMs: z.number().positive() }),
  /**
   * Lines up for a charge: it finds a clear run at you, from no closer than
   * `near` and no farther than `far`, and waits there.
   */
  z.strictObject({ kind: z.literal('charge'), near: px, far: px }),
  /** Never moves. */
  z.strictObject({
    kind: z.literal('stand'),
    /**
     * Added in Phase 10: it turns at this rate all the time, in place of
     * facing you, and what it fires straight ahead goes round with it.
     */
    turn: z
      .strictObject({
        degPerSec: z.number().positive(),
        /** It turns back the other way this often, after a sign this long. Never when left out. */
        back: z
          .strictObject({ everyMs: z.number().positive(), signMs: z.number().positive() })
          .refine(({ everyMs, signMs }) => signMs < everyMs, {
            message: 'signMs must be shorter than everyMs, which it is the last part of',
          })
          .optional(),
      })
      .optional(),
  }),
  /**
   * Backs away when you come nearer than `near`, and follows when you are
   * farther than `far`. In between it walks round you at `strafe` of its
   * speed. One that `seeksSight` also comes on until it can see you.
   */
  z.strictObject({
    kind: z.literal('keepAway'),
    near: px,
    far: px,
    strafe: z.number().min(0).max(1).default(0),
    seeksSight: z.boolean().default(true),
  }),
  /**
   * Walks one way for `legMs`, then another. Each leg heads for you `pull` of
   * the time, but no closer than `near`, and anywhere at random the rest.
   */
  z.strictObject({
    kind: z.literal('wander'),
    legMs: z.number().positive(),
    pull: z.number().min(0).max(1),
    near: px,
  }),
  /**
   * Stays `gap` behind the nearest enemy it can protect, on the far side from
   * you. With none left it keeps away from you, as `keepAway` does.
   */
  z.strictObject({ kind: z.literal('escort'), gap: px, near: px, far: px }),
]);
export type MoveDef = z.infer<typeof MoveDefSchema>;

/** Added in Phase 10: how a body runs along a lane, whether at you or to change places with another. */
const run = {
  /** Pixels per second. */
  speed: z.number().positive(),
  /** Armour pips lost when it runs into you. */
  contactDamage: z.int().min(0),
  /** How long it stands there after, doing nothing. */
  stunMs: z.number().min(0),
  /** Bullets that lie still, left along its way this far apart. */
  trail: z.strictObject({ patternId: id, everyPx: z.number().positive() }).optional(),
};

/** What every attack has. */
const attackBase = {
  /** The wait after it, before the next one. */
  cooldownMs: z.number().min(0),
  /** The enemy stops and shows a warning for this long first. */
  windupMs: z.number().min(0).default(0),
  /** For this last part of the windup, and for the attack itself, it no longer turns to follow you. */
  lockMs: z.number().min(0).default(0),
  /** It is passed over while you are nearer than `minRange` or farther than `maxRange`... */
  minRange: px.default(0),
  maxRange: px.optional(),
  /** ...or, with this, while cover hides you. */
  needsSight: z.boolean().default(false),
};

/** One thing an enemy does. It goes through its list in order, passing over what it cannot do now. */
export const AttackDefSchema = z
  .discriminatedUnion('kind', [
    /** Fires a pattern. */
    z.strictObject({
      kind: z.literal('fire'),
      patternId: id,
      /** Where from: itself, or the room's edges, a new one for each volley, inward. */
      origin: z.enum(['self', 'edges']).default('self'),
      /** How far off its aim may be, at random, either way. */
      spreadDeg: z.number().min(0).max(180).default(0),
      /** Whether it stands still until the pattern is over, too. */
      still: z.boolean().default(false),
      /** What the windup shows: a glow, or a line along the way it will fire. */
      warning: z.enum(['glow', 'line']).default('glow'),
      /** Its foot comes down as it fires, and hurts you in this circle round it. The windup shows the circle. */
      stamp: z.strictObject({ radius: z.number().positive(), damage: z.int().min(1) }).optional(),
      ...attackBase,
    }),
    /** Calls in up to `count` enemies, never having more than `max` of its own. They die with it. */
    z.strictObject({
      kind: z.literal('summon'),
      enemyId: id,
      count: z.int().min(1),
      max: z.int().min(1),
      ...attackBase,
    }),
    /** Charges along the lane its windup shows, until cover, a wall or `distance`. */
    z.strictObject({
      kind: z.literal('charge'),
      ...run,
      distance: z.number().positive(),
      /** How far off the straight line to you it goes, to one side or the other. */
      swerveDeg: z.number().min(0).max(180).default(0),
      /**
       * Added in Phase 10: more charges straight after it, each aimed anew,
       * after a windup and a lock of its own. It stands there after the last.
       */
      again: z.array(z.strictObject({ windupMs: z.number().positive(), lockMs: px })).optional(),
      /** Added in Phase 10: a pattern that comes back off the wall or the cover that stops it. */
      burst: id.optional(),
      /**
       * Added in Phase 10: what happens when cover stops it, and not a wall
       * of the room or a crate: it hurts itself by this much, stands there
       * this long, and charges no more.
       */
      crash: z.strictObject({ damage: px, stunMs: px }).optional(),
      ...attackBase,
    }),
  ])
  .superRefine((attack, ctx) => {
    const refuse = (path: string, message: string): void =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (attack.lockMs > attack.windupMs) {
      refuse('lockMs', 'must be no longer than windupMs, which it is the last part of');
    }
    if (attack.kind === 'charge' && attack.again?.some((next) => next.lockMs > next.windupMs)) {
      refuse('again', 'each lockMs must be no longer than its windupMs');
    }
    if (attack.maxRange !== undefined && attack.maxRange <= attack.minRange) {
      refuse('maxRange', 'must be more than minRange');
    }
    const shows =
      attack.kind === 'charge' ||
      (attack.kind === 'fire' && (attack.stamp !== undefined || attack.warning === 'line'));
    if (shows && attack.windupMs === 0) {
      refuse('windupMs', 'a charge, a stamp and a line need a windup, so you can see them coming');
    }
  });
export type AttackDef = z.infer<typeof AttackDefSchema>;
export type FireDef = Extract<AttackDef, { kind: 'fire' }>;
export type SummonDef = Extract<AttackDef, { kind: 'summon' }>;
export type ChargeDef = Extract<AttackDef, { kind: 'charge' }>;

export const AttacksSchema = z.array(AttackDefSchema).min(1);

/**
 * What the other one of a pair does (plan, Phase 10: the Twain), while the
 * first does the `move` and the `attacks` beside it. Then they change places.
 */
export const PairDefSchema = z.strictObject({
  move: MoveDefSchema,
  attacks: AttacksSchema,
  /** Its first attack comes this long after the other's, each time they have changed. */
  offsetMs: z.number().min(0).default(0),
  /** They change this long after they last did, once neither is attacking... */
  swapMs: z.number().positive(),
  /** ...and after a sign this long. */
  signMs: z.number().positive(),
  /** With this, each runs to where the other stood, along a lane the sign shows. */
  cross: z.strictObject(run).optional(),
});
export type PairDef = z.infer<typeof PairDefSchema>;
