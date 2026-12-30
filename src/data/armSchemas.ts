import * as z from 'zod';
import { FORM_IDS } from './modelIds';
import { partBase, powerDraw, weight } from './partBase';

/** The shape of an arm in parts.json, and of the sound it makes. partSchemas.ts passes these on. */

/**
 * A placeholder sound, made in code (gameAudio.ts): a `wave` tone sliding
 * from `hz` to `hz` × `drop`, with some hiss mixed in, fading out over
 * `ms`. The sound groups in soundTuning.ts have the same numbers.
 */
export const SoundDefSchema = z.strictObject({
  wave: z.enum(['sine', 'square', 'sawtooth', 'triangle']),
  volume: z.number().min(0).max(1),
  /** The pitch it starts at. */
  hz: z.number().min(20).max(4000),
  /** How long it takes to fade out. */
  ms: z.number().min(10).max(1000),
  /** The pitch it ends at, as a multiple of where it started. */
  drop: z.number().min(0.05).max(2),
  /** How loud the hiss is, against the tone. */
  noise: z.number().min(0).max(1),
});

export type SoundDef = z.infer<typeof SoundDefSchema>;

/**
 * An arm. Most are guns, which fire the pattern `patternId` names. One with a
 * `sweep` or a `shield` has no pattern: it cuts, or it blocks, instead. A gun
 * may have one twist: a `charge`, a `spinUpMs`, an `auto` that aims it, or an
 * `echoMs`.
 */
export const ArmPartSchema = z
  .strictObject({
    ...partBase,
    slot: z.literal('arm'),
    powerDraw,
    weight,
    /** The pattern each shot fires, from patterns.json. Only a gun has one, and every gun must. */
    patternId: z.string().min(1).optional(),
    /** Shots, or sweeps, a second while the trigger is held. A charged arm's most shots a second. */
    fireRate: z.number().min(0).default(0),
    /** Heat each shot or sweep adds. A charged arm's shot adds its share of this. */
    heatPerShot: z.number().min(0).default(0),
    /** How far ahead of the arm's mount its shots start. */
    barrelLength: z.number().min(0).default(0),
    /** What it is drawn as, and whether the hand holds it or the shoulder carries it. */
    model: z.strictObject({ form: z.enum(FORM_IDS), mount: z.enum(['hand', 'shoulder']) }),
    /** What each shot, each sweep or each bullet stopped sounds like. */
    sound: SoundDefSchema,
    /**
     * Hold the trigger to charge, let go to fire. A shot's damage and heat
     * grow with the charge. Left out, the arm fires while the trigger is held.
     */
    charge: z
      .strictObject({
        /** How long the trigger must be held for a full charge. */
        fullMs: z.number().positive(),
        /** Letting go sooner than this fires nothing. */
        minMs: z.number().min(0),
        /** Each bullet's damage at full charge. Less charge does its share, at least 1. */
        fullDamage: z.int().min(1),
      })
      .optional(),
    /**
     * How long the trigger must be held to reach the full fire rate. Where
     * it starts, and how fast it falls again, are in partTuning.ts.
     */
    spinUpMs: z.number().positive().optional(),
    /** The arm aims and fires by itself, at the nearest enemy it has a clear line to. The trigger does nothing. */
    auto: z
      .strictObject({
        /** How far it can see, from its mount to the enemy's edge, in pixels. */
        range: z.number().positive(),
      })
      .optional(),
    /**
     * Added in Phase 5: every volley is fired again this long after, from
     * where you fired it and the same way, for no more heat.
     */
    echoMs: z.number().positive().optional(),
    /** Cuts an arc in front of the mech. It hurts each enemy in it once, and destroys the enemy bullets in it. */
    sweep: z
      .strictObject({
        /** How far it reaches from the mech's centre, in pixels. */
        radius: z.number().positive(),
        arcDeg: z.number().positive().max(360),
        damage: z.int().min(1),
        /** How long the arc goes on cutting. */
        ms: z.number().positive(),
      })
      .optional(),
    /** Held up while the trigger is held, it stops the enemy bullets that meet its arc from outside. */
    shield: z
      .strictObject({
        /** How far in front of the mech's centre it stands, in pixels. */
        radius: z.number().positive(),
        arcDeg: z.number().positive().max(360),
        /** Heat each bullet it stops adds. */
        heatPerBullet: z.number().min(0),
        /** The share of its speed the mech walks at while the shield is up. */
        speedShare: z.number().min(0).max(1),
      })
      .optional(),
  })
  .superRefine((arm, ctx) => {
    const refuse = (path: string, message: string): void =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    const uses = [arm.patternId, arm.sweep, arm.shield].filter((use) => use !== undefined);
    if (uses.length !== 1) refuse('patternId', 'an arm needs one of patternId, sweep or shield');
    const { charge, spinUpMs, auto, echoMs } = arm;
    const twists = [charge, spinUpMs, auto, echoMs].filter((twist) => twist !== undefined);
    if (twists.length > 1) {
      refuse('charge', 'an arm has at most one of charge, spinUpMs, auto and echoMs');
    }
    if (twists.length > 0 && arm.patternId === undefined) {
      refuse('patternId', 'only a gun may have a charge, a spinUpMs, an auto or an echoMs');
    }
    if (arm.shield === undefined && arm.fireRate === 0) {
      refuse('fireRate', 'must be above 0, or the arm would never fire');
    }
  });
