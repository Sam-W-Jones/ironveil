import * as z from 'zod';
import { MAX_DASH_CHARGES } from '../sim/limits';
import { ArmPartSchema } from './armSchemas';
import { DRESS_IDS, FORM_IDS, FRAME_IDS } from './modelIds';
import { dashAbilities } from './dashSchemas';
import { CoreQuirkSchema, LegsQuirkSchema } from './quirkSchemas';
import { partBase, powerDraw, weight } from './partBase';
import {
  coolsByGraze,
  driftOf,
  exchangeFields,
  intakeFields,
  oppositeFields,
} from './strangeSchemas';

/**
 * The shapes of parts.json and builds.json. schemas.ts passes these on, so
 * the rest of the game reads every shape from there. Arms, the kind with the
 * most to say, are in armSchemas.ts.
 */

export * from './armSchemas';
export { TierSchema, type Tier } from './partBase';

/** The kinds of part a core may put in another's place. */
const GearKindSchema = z.enum(['arm', 'back']);

/** What a part wears over its frame, if anything: see src/models/dress.ts. */
const dress = z.enum(DRESS_IDS).optional();

/** A core: armour pips, heat capacity and cooling. */
export const CorePartSchema = z.strictObject({
  ...partBase,
  slot: z.literal('core'),
  /** The power every other part draws on. A build may not draw more. */
  powerSupply: z.number().min(0),
  weight,
  /** Hits the mech takes before parts start going offline. */
  pips: z.int().min(1),
  /** The heat at which the arms overheat and lock. */
  heatCapacity: z.number().positive(),
  /** How fast heat falls once it starts cooling, per second. */
  coolRate: z.number().min(0),
  /** The pause after the last shot before heat starts cooling. */
  coolDelayMs: z.number().min(0),
  /**
   * Added in Phase 5: reaching the limit never locks the arms. It costs an
   * armour pip instead, and takes this much heat off. Left out, it locks them.
   */
  heatPerPip: z.number().positive().optional(),
  /**
   * Added in Phase 12: the enemies' whole side of the room goes at its full
   * pace only while you move. While you stand still it keeps this share of it,
   * and it takes this long to go from the one to the other. Your heat goes by
   * the same pace if it is held too, so it does not fall while you stand.
   * Offline, it does nothing.
   */
  held: z
    .strictObject({
      share: z.number().min(0).max(1),
      easeMs: z.number().min(0),
      heat: z.boolean().optional(),
    })
    .optional(),
  /** Added in Phase 12: near misses are what cools it. */
  coolsByGraze: coolsByGraze.optional(),
  /**
   * Added in Phase 12: what a slot takes in place of its usual kind. Left out,
   * each takes that. Only the head ever takes a head, and nothing else may
   * take the core's place or the legs'.
   */
  takes: z
    .strictObject({
      leftArm: GearKindSchema.optional(),
      rightArm: GearKindSchema.optional(),
      head: GearKindSchema.optional(),
      back: GearKindSchema.optional(),
    })
    .optional(),
  /** Added in Phase 12: what upgrades give a core. See quirkSchemas.ts. */
  quirk: CoreQuirkSchema.optional(),
  /** The torso and arms it is drawn as. */
  model: z.strictObject({ frame: z.enum(FRAME_IDS), dress }),
});

/** How legs move. The four legs of `quad` have a shape of their own, whatever their frame. */
export const GaitSchema = z.enum(['fly', 'hover', 'dart', 'slip', 'quad', 'six', 'tracks']);
export type Gait = z.infer<typeof GaitSchema>;

/** Legs: walking speed and the dash. */
export const LegsPartSchema = z.strictObject({
  ...partBase,
  slot: z.literal('legs'),
  powerDraw,
  /** The weight the legs carry at full speed. More slows the walk and the dash. */
  carry: z.number().min(0),
  /** Weight never slows steady legs, however far over their carry it goes. */
  steady: z.boolean().default(false),
  /** Pixels per second. */
  moveSpeed: z.number().min(0),
  /**
   * Gliding legs speed up and slow down rather than starting and stopping
   * at once, and come out of a dash gliding. Left out, the legs walk.
   */
  glide: z
    .strictObject({
      /** From a standstill to full speed, with a direction held. */
      speedUpMs: z.number().min(0),
      /** From full speed to a standstill, with no direction held. */
      slowDownMs: z.number().min(0),
    })
    .optional(),
  /** Added in Phase 12: nothing slows them but walls, and speed makes you hit harder. */
  drift: driftOf.optional(),
  /** Added in Phase 12: what upgrades give legs besides their dash. See quirkSchemas.ts. */
  quirk: LegsQuirkSchema.optional(),
  /** The legs they are drawn as, and how those carry the mech: on thrusters, or on the floor. */
  model: z.strictObject({ frame: z.enum(FRAME_IDS), gait: GaitSchema, dress }),
  dash: z
    .strictObject({
      /** How far a dash goes, in pixels. */
      distance: z.number().min(0),
      durationMs: z.number().min(0),
      /** How long the mech cannot be hit, from the start of the dash. */
      invulnMs: z.number().min(0),
      /** From the start of one dash to the earliest start of the next, or how long one charge takes to come back. */
      cooldownMs: z.number().min(0),
      /**
       * How many dashes they hold ready. With one left, the next can start as
       * soon as the last is over. Charges come back one at a time.
       */
      charges: z.int().min(1).max(MAX_DASH_CHARGES).default(1),
      /** Added in Phase 5: the dash goes through cover, and ends clear of it. Walls stop it like any other. */
      slips: z.boolean().default(false),
      ...dashAbilities,
    })
    .refine(({ slips, springs }) => !slips || springs === undefined, {
      path: ['springs'],
      message: 'a dash that goes through cover has nothing to spring off',
    })
    .refine(({ aimed, slips }) => !aimed || slips, {
      path: ['aimed'],
      message: 'a dash to where you aim goes over cover, so it needs `slips`',
    }),
});

/** What every head has. Each names its behaviour, with that behaviour's numbers. */
const headBase = {
  ...partBase,
  slot: z.literal('head'),
  powerDraw,
  weight,
  /** The head it is drawn as. */
  model: z.strictObject({ frame: z.enum(FRAME_IDS), dress }),
};

/** A head: it shows you something, or changes how a fight pays. */
export const HeadPartSchema = z.discriminatedUnion('behaviour', [
  z.strictObject({
    ...headBase,
    /** Shows where each enemy's next pattern will go, before it fires. */
    behaviour: z.literal('scanner'),
    /** How long before an enemy's next pattern starts the scanner shows it. */
    warnMs: z.number().min(0),
  }),
  z.strictObject({
    ...headBase,
    /** Bends your bullets toward enemies. Shells, which are thrown, fly as they were. */
    behaviour: z.literal('tracker'),
    /** How far each bullet may turn, in degrees a second, on top of its pattern's own homing. */
    homing: z.number().min(0),
  }),
  z.strictObject({
    ...headBase,
    /** More salvage, and better. */
    behaviour: z.literal('prospector'),
    /** Every chance of a part is this many times as good. */
    dropScale: z.number().min(0),
    /** The odds of each tier are this many times those of the tier below it, against what loot.json says. */
    tierScale: z.number().min(0),
  }),
  z.strictObject({
    ...headBase,
    /** A kill takes heat off your arms. */
    behaviour: z.literal('coolant'),
    heatPerKill: z.number().min(0),
  }),
  z.strictObject({
    ...headBase,
    /** Shows phantoms plainly, and the way every enemy bullet is going. */
    behaviour: z.literal('sight'),
    /** How much of each bullet's way is drawn: where it goes in this long. */
    pathMs: z.number().positive(),
  }),
  z.strictObject({
    ...headBase,
    /** Your bullets go where you point for as long as they fly. */
    behaviour: z.literal('guide'),
    /** How far each may turn, in degrees a second. */
    turnDeg: z.number().positive(),
  }),
  z.strictObject({
    ...headBase,
    /** Takes in the bullets before you while the trigger is free, and gives them back as yours. */
    behaviour: z.literal('intake'),
    ...intakeFields,
  }),
]);

/** What every back part has. Each names its behaviour, with that behaviour's numbers. */
const backBase = {
  ...partBase,
  slot: z.literal('back'),
  powerDraw,
  weight,
  /** What it is drawn as, on the mech's back. */
  model: z.strictObject({ form: z.enum(FORM_IDS) }),
};

/** A back part: an ability on Q, with a recharge, or a boost that is always on. */
export const BackPartSchema = z.discriminatedUnion('behaviour', [
  z.strictObject({
    ...backBase,
    /** Q clears the enemy bullets near the mech. */
    behaviour: z.literal('pulse'),
    /** Enemy bullets reaching within this many pixels of the mech's centre are cleared. */
    radius: z.number().min(0),
    /** From one pulse to the earliest next one. */
    cooldownMs: z.number().min(0),
    /** Added in Phase 12: the bullets it clears fly outward as yours. */
    turns: z.boolean().default(false),
  }),
  z.strictObject({
    ...backBase,
    /** More dashes held ready, whatever the legs. */
    behaviour: z.literal('jets'),
    dashCharges: z.int().min(1).max(MAX_DASH_CHARGES),
  }),
  z.strictObject({
    ...backBase,
    /** Q sheds all your heat, an overheat too, and hurts the enemies near you by how much there was. */
    behaviour: z.literal('vent'),
    /** Enemies reaching within this many pixels of the mech's centre are hurt. */
    radius: z.number().min(0),
    /** The damage of a vent from full heat. Less heat does its share. */
    fullDamage: z.int().min(1),
    /** From one vent to the earliest next one. */
    cooldownMs: z.number().min(0),
  }),
  z.strictObject({
    ...backBase,
    /** Q raises a shield all round the mech, which takes one hit whole. */
    behaviour: z.literal('aegis'),
    /** How long it stays up with nothing hitting it. */
    upMs: z.number().positive(),
    /** How long nothing can hit the mech after the shield has taken a hit. */
    graceMs: z.number().min(0),
    /** From the shield going down, by a hit or by itself, to the earliest next one. */
    cooldownMs: z.number().min(0),
  }),
  z.strictObject({
    ...backBase,
    /** Q slows every enemy bullet and shell in the room, those fired meanwhile too. */
    behaviour: z.literal('stillness'),
    /** The share of their speed they keep. */
    slowShare: z.number().min(0).max(1),
    /** How long they stay that slow... */
    slowMs: z.number().positive(),
    /** ...and how long they then take to be back at full speed. */
    easeMs: z.number().min(0),
    /** From one use to the earliest next one. */
    cooldownMs: z.number().min(0),
  }),
  z.strictObject({
    ...backBase,
    /** Added in Phase 12: Q throws you at the enemy you point at, and your melee arms strike as you arrive: see rush.ts. */
    behaviour: z.literal('rush'),
    /** How far off that enemy may be, to its edge. */
    range: z.number().positive(),
    /** In pixels a second. */
    speed: z.number().positive(),
    /** How long nothing can hit you after you arrive. Nothing can on the way. */
    graceMs: z.number().min(0),
    cooldownMs: z.number().min(0),
    /** You come out on its far side, if there is room there. */
    behind: z.boolean().default(false),
    /** It is ready at once if what you were thrown at is destroyed this soon after. */
    againMs: z.number().positive().optional(),
  }),
  z.strictObject({
    ...backBase,
    /** Another mech stands across the room and does what yours does. */
    behaviour: z.literal('opposite'),
    ...oppositeFields,
  }),
  z.strictObject({
    ...backBase,
    /** Q changes places with the enemy you point at. */
    behaviour: z.literal('exchange'),
    ...exchangeFields,
  }),
]);

/** Any part. */
export const PartDefSchema = z
  .discriminatedUnion('slot', [
    CorePartSchema,
    LegsPartSchema,
    ArmPartSchema,
    HeadPartSchema,
    BackPartSchema,
  ])
  .refine(({ tier, exposure }) => (tier === 'veil') === exposure > 0, {
    path: ['exposure'],
    message: 'a part adds exposure if it is of the veil tier, and only then',
  })
  .refine((part) => part.slot !== 'legs' || !part.glide || !part.drift, {
    path: ['drift'],
    message: 'legs that nothing slows have no glide to slow down by',
  })
  .refine(({ tier, strange }) => !strange || tier === 'veil', {
    path: ['strange'],
    message: 'only a part of the veil tier may be strange',
  })
  .refine(({ mod, upgrade, base }) => ((mod ?? upgrade) === undefined) === (base === undefined), {
    path: ['base'],
    message:
      'a part with a modifier or an upgrade names the part it was made from, and no other does',
  });
export type PartDef = z.infer<typeof PartDefSchema>;

const slotPart = z.string().min(1);

/**
 * A build: the part in each slot, by id. The core and legs are never empty.
 * src/sim/build.ts lists the slots and the kind of part each takes.
 */
export const BuildDefSchema = z.strictObject({
  id: z.string().min(1),
  /** How the menu offers it to start a run with. Without this it is not offered. */
  start: z
    .strictObject({
      name: z.string().min(1),
      /** One or two sentences on what it does. */
      description: z.string().min(1),
      /** The sector whose boss opens it when beaten, whichever it was, or null for one that is always open. */
      opensAfter: z.string().min(1).nullable(),
    })
    .optional(),
  slots: z.strictObject({
    core: slotPart,
    legs: slotPart,
    leftArm: slotPart.nullable(),
    rightArm: slotPart.nullable(),
    head: slotPart.nullable(),
    back: slotPart.nullable(),
  }),
});
export type BuildDef = z.infer<typeof BuildDefSchema>;
