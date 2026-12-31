import * as z from 'zod';
import { FamilySchema } from './families';
import { MELEE_USES, meleeUses } from './meleeSchemas';
import { FORM_IDS } from './modelIds';
import { pairedArm, pairedShield } from './pairSchemas';
import { partBase, powerDraw, weight } from './partBase';
import { handOf, orbitOf, sinkOf } from './strangeSchemas';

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
 * `echoMs`. The abilities of Phase 12, at the end, may go with any of them that
 * they mean something for.
 */
export const ArmPartSchema = z
  .strictObject({
    ...partBase,
    slot: z.literal('arm'),
    /** Added in Phase 12: the kind of arm it is, for the heads, back parts and couplings that work with a kind. */
    family: FamilySchema,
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
        /** Added in Phase 12: a full charge fires this other pattern, which gets its damage. */
        full: z.string().min(1).optional(),
        /** Added in Phase 12: held this much longer once it is full, it goes off by itself. Left out, it waits for ever. */
        holdMs: z.number().min(0).optional(),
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
        /** Added in Phase 12: how many drones there are, each with a target of its own. */
        count: z.int().min(1).max(2).default(1),
        /** Added in Phase 12: it flies to where you aim instead, this far from you at most, and shoots from there. */
        sent: z.strictObject({ leash: z.number().positive() }).optional(),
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
        /** Added in Phase 12: the bullets it cuts go back the way they came, as yours. */
        turns: z.boolean().default(false),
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
        /** Added in Phase 12: the bullets it stops go back the way they came, as yours. */
        turns: z.boolean().default(false),
        /** Added in Phase 12: a dash with it up strikes and shoves what is in front. */
        ram: z
          .strictObject({
            damage: z.int().min(1),
            /** How far it throws each enemy, in pixels. */
            shove: z.number().min(0),
            /** How far past the shield's own reach it strikes. */
            reach: z.number().min(0),
          })
          .optional(),
        ...pairedShield,
      })
      .optional(),
    /**
     * Added in Phase 12: how far each shot or sweep throws the mech back, in
     * pixels. Below 0 it throws it forward. A charged shot does its share.
     */
    kick: z.number().optional(),
    /** Added in Phase 12: one shot in every `shots` fires this other pattern. */
    every: z.strictObject({ shots: z.int().min(2), patternId: z.string().min(1) }).optional(),
    /** Added in Phase 12: it fires faster the longer the trigger is held. */
    ramp: z
      .strictObject({
        /** How long until it is at its fastest. */
        upMs: z.number().positive(),
        /** How long until it is back at its own rate once you let go. */
        downMs: z.number().min(0),
        /** How many times its fire rate it then has. */
        rate: z.number().min(1),
        /** The share of its speed the mech then walks at. */
        walkShare: z.number().min(0).max(1),
      })
      .optional(),
    /**
     * Added in Phase 12: as you dash it fires at once, trigger or none, or a
     * charged arm has its full charge for as long as the dash lasts.
     */
    onDash: z.enum(['fire', 'charge']).optional(),
    /** Added in Phase 12: nothing hurts you for this long after each shot or sweep. */
    untouchedMs: z.number().positive().optional(),
    /**
     * Added in Phase 12: at full spin the barrels cut the enemy bullets in an
     * arc in front of you, for a little heat each. It needs a spinUpMs.
     */
    grind: z
      .strictObject({
        radius: z.number().positive(),
        arcDeg: z.number().positive().max(360),
        /** How far up its spin the arm must be, from 0 to 1. */
        spinShare: z.number().min(0).max(1),
        heatPerBullet: z.number().min(0),
      })
      .optional(),
    /**
     * Added in Phase 12: it does not fire while the trigger is held. Held, it
     * marks the enemy under your aim, one every `markMs`, up to `max`. Let go,
     * and a shot of its pattern flies at each.
     */
    paint: z
      .strictObject({
        max: z.int().min(1).max(12),
        markMs: z.number().positive(),
        /** How far from the aim point an enemy's edge may be and still be marked. */
        reach: z.number().min(0),
      })
      .optional(),
    /** Added in Phase 12: for a melee arm, how many plain hits each of its hits is worth to your guard. */
    guardWorth: z.number().positive().optional(),
    ...meleeUses,
    /** Added in Phase 12: the shots circle you until the trigger is let go. */
    orbit: orbitOf.optional(),
    /** Added in Phase 12, each in place of a pattern: it throws a point that draws things in... */
    sink: sinkOf.optional(),
    /** ...or it is a hand of its own, which strikes at the aim point. */
    hand: handOf.optional(),
    ...pairedArm,
  })
  .superRefine((arm, ctx) => {
    const refuse = (path: string, message: string): void =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    const melee = MELEE_USES.filter((use) => arm[use] !== undefined);
    const others = (['patternId', 'sweep', 'shield', 'sink', 'hand'] as const).filter(
      (use) => arm[use] !== undefined,
    );
    if (others.length + melee.length !== 1) {
      const all = ['patternId', 'sweep', 'shield', 'sink', 'hand', ...MELEE_USES];
      refuse('patternId', `an arm needs one of ${all.join(', ')}`);
    }
    if (arm.orbit && arm.patternId === undefined) {
      refuse('orbit', 'only a gun has shots that could circle you');
    }
    const { spinUpMs, auto, echoMs, pile } = arm;
    if (pile && !arm.charge) refuse('pile', 'a pile driver needs a charge, which is its blow');
    // A pile driver's charge is its own.
    const charge = pile ? undefined : arm.charge;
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
    const { shield, kick, every, ramp, onDash, patternId } = arm;
    if (arm.guardWorth !== undefined && melee.length === 0 && !arm.sweep && !arm.hand) {
      refuse('guardWorth', 'only a melee arm gives guard');
    }
    if (melee.length > 0 && ramp)
      refuse('ramp', 'only a gun or a blade fires faster as it goes on');
    if (melee.some((use) => use !== 'pile') && (kick !== undefined || onDash)) {
      refuse('kick', 'of the melee arms only a blade and a pile driver kick, or go by your dash');
    }
    if (shield && (kick !== undefined || ramp || onDash)) {
      refuse('shield', 'a shield never fires, so it has no kick, ramp or onDash');
    }
    if (every && arm.patternId === undefined) refuse('every', 'only a gun has another pattern');
    const { untouchedMs, grind, paint } = arm;
    if (untouchedMs && (shield || arm.fireRate === 0))
      refuse('untouchedMs', 'needs an arm that fires or cuts');
    if (grind && spinUpMs === undefined) refuse('grind', 'needs a spinUpMs: it works at full spin');
    if (paint && (patternId === undefined || twists.length > 0 || every || ramp || onDash)) {
      refuse(
        'paint',
        'is for a plain gun: no charge, spinUpMs, auto, echoMs, every, ramp or onDash',
      );
    }
    if (arm.auto?.sent && arm.auto.count > 1) refuse('auto', 'a drone sent out is one, not a pair');
    if (ramp && arm.charge)
      refuse('ramp', 'a charged arm fires when you let go, so it has no ramp');
    if (onDash && (onDash === 'charge') !== (arm.charge !== undefined)) {
      refuse('onDash', "is 'charge' for an arm with a charge, and 'fire' for any other");
    }
  });
