import * as z from 'zod';
import { MACHINE_IDS, SIGN_IDS } from './modelIds';

/**
 * The shapes of enemies: their types (enemies.json) and the traits that make
 * one an elite (elites.json). enemyChecks.ts checks them against each other
 * and against the patterns. schemas.ts passes these on, with the patterns'
 * own shape, so the rest of the game reads every shape from there.
 */

export * from './patternSchemas';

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
  z.strictObject({ kind: z.literal('stand') }),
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
      /** Pixels per second. */
      speed: z.number().positive(),
      distance: z.number().positive(),
      /** Armour pips lost when it runs into you. */
      contactDamage: z.int().min(0),
      /** How long it stands there after, doing nothing. */
      stunMs: z.number().min(0),
      /** How far off the straight line to you it goes, to one side or the other. */
      swerveDeg: z.number().min(0).max(180).default(0),
      ...attackBase,
    }),
  ])
  .superRefine((attack, ctx) => {
    const refuse = (path: string, message: string): void =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (attack.lockMs > attack.windupMs) {
      refuse('lockMs', 'must be no longer than windupMs, which it is the last part of');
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

const attacks = z.array(AttackDefSchema).min(1);

const hex = z.string().regex(/^#[0-9a-f]{6}$/i);

const look = {
  /** Its size, 1 being as drawn. */
  scale: z.number().positive().default(1),
  /** Paints its armour, as #rrggbb. White leaves it graphite. */
  tint: hex.default('#ffffff'),
  /** Added in Phase 7: how polished its armour is, from 0 to 1. */
  gloss: z.number().min(0).max(1).default(0),
  /**
   * Added in Phase 7: a light of its own in place of the orange, in its eyes,
   * on its panels and along its edges: one for each phase, and the last holds
   * for any after it. `strength` is how bright all but the eyes are, and it
   * beats this many times a second. None leaves it lit like every machine.
   */
  lit: z
    .array(
      z.strictObject({
        color: hex,
        strength: z.number().positive().max(2),
        beatHz: z.number().min(0).max(3).default(0),
      }),
    )
    .default([]),
};

/** An enemy type (the handover's EnemyDef). */
export const EnemyDefSchema = z
  .strictObject({
    id,
    name: z.string().min(1),
    /** Added in Phase 5: one plain line on what it does in a fight, for the codex. No lore. */
    description: z.string().min(1),
    /** Added in Phase 3: what it is to a run. A boss drops parts of its own. */
    rank: z.enum(['common', 'boss']).default('common'),
    /** Added in Phase 4: whether the sandbox brings it in. */
    sandbox: z.boolean().default(false),
    health: z.number().positive(),
    radius: z.number().positive(),
    /** Pixels per second. */
    moveSpeed: z.number().min(0),
    /** Added in Phase 4: it passes over cover. It never fires while it is over it. */
    flies: z.boolean().default(false),
    /** Added in Phase 1: armour pips lost when its body touches your cockpit. */
    contactDamage: z.int().min(0).default(1),
    move: MoveDefSchema,
    attacks,
    /**
     * Added in Phase 4: your bullets that meet this arc of its front are
     * stopped, unless they pierce shields. It turns no faster than this.
     */
    plate: z
      .strictObject({
        arcDeg: z.number().positive().max(360),
        turnDegPerSec: z.number().positive(),
      })
      .optional(),
    /**
     * Added in Phase 4: other enemies this close to it, centre to centre,
     * take only this share of the damage. It never shields another like it.
     */
    aura: z
      .strictObject({ radius: z.number().positive(), damageScale: z.number().min(0).max(1) })
      .optional(),
    /**
     * Added in Phase 4: a boss's later phases. Each begins once its health is
     * down to this share, and takes the place of how it moves and attacks.
     */
    phases: z
      .array(
        z.strictObject({
          belowHealth: z.number().gt(0).lt(1),
          move: MoveDefSchema,
          attacks,
        }),
      )
      .default([]),
    /** What it is drawn as: a machine, or a mech wearing a build from builds.json. The hit circle is `radius` alone, whatever the model. */
    model: z.union([
      z.strictObject({ machine: z.enum(MACHINE_IDS), ...look }),
      z.strictObject({ mech: id, ...look }),
    ]),
  })
  .superRefine((def, ctx) => {
    const refuse = (path: (string | number)[], message: string): void =>
      ctx.addIssue({ code: 'custom', path, message });
    def.phases.forEach(({ belowHealth }, i) => {
      if (i > 0 && belowHealth >= def.phases[i - 1].belowHealth) {
        refuse(['phases', i, 'belowHealth'], 'must be lower than the phase before');
      }
    });
    if (def.phases.length > 0 && def.rank !== 'boss') refuse(['phases'], 'only a boss has phases');
    if (def.move.kind === 'escort' && !def.flies) {
      refuse(['move'], 'an escort must fly: it takes no way round cover');
    }
  });
export type EnemyDef = z.infer<typeof EnemyDefSchema>;

/** A trait that makes any enemy an elite. What it leaves out stays as it was. */
export const TraitDefSchema = z
  .strictObject({
    id,
    name: z.string().min(1),
    /** Multiplies its health... */
    healthScale: z.number().positive().default(1),
    /** ...its walking speed... */
    speedScale: z.number().positive().default(1),
    /** ...and the waits between its attacks. Their warnings stay as long as ever. */
    cooldownScale: z.number().positive().default(1),
    /** The id of a pattern fired where it dies. */
    burst: id.optional(),
    /** Added in Phase 7: what is drawn at its feet, so that you can tell the trait. */
    sign: z.enum(SIGN_IDS),
    /** Added in Phase 10: traits an elite with this one never has as its second, by id. Say why where it is set. */
    notWith: z.array(id).default([]),
  })
  .refine((t) => t.healthScale > 1 || t.speedScale > 1 || t.cooldownScale < 1 || t.burst, {
    message: 'a trait must make an enemy harder in some way',
  });
export type TraitDef = z.infer<typeof TraitDefSchema>;
