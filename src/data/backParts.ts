import * as z from 'zod';
import { MAX_DASH_CHARGES } from '../sim/limits';
import { backUpgrades, familyBacks } from './backSchemas';
import { servesSchema } from './families';
import { FORM_IDS } from './modelIds';
import { partBase, powerDraw, weight } from './partBase';
import { exchangeFields, oppositeFields } from './strangeSchemas';

/** The back parts of parts.json, by what each does. What Phase 12 added to them is in backSchemas.ts. */

/** What every back part has. Each names its behaviour, with that behaviour's numbers. */
const backBase = {
  ...partBase,
  slot: z.literal('back'),
  powerDraw,
  weight,
  /** Added in Phase 12: the kinds of arm it works with, for a part that works with some. */
  serves: servesSchema,
  /** What it does with none of them fitted, for the refit screen. */
  alone: z.string().min(1).optional(),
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
    ...backUpgrades.pulse,
  }),
  z.strictObject({
    ...backBase,
    /** More dashes held ready, whatever the legs. */
    behaviour: z.literal('jets'),
    dashCharges: z.int().min(1).max(MAX_DASH_CHARGES),
    ...backUpgrades.jets,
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
    ...backUpgrades.vent,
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
    ...backUpgrades.aegis,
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
  z.strictObject({ ...backBase, ...familyBacks.rack }),
  z.strictObject({ ...backBase, ...familyBacks.bank }),
  z.strictObject({ ...backBase, ...familyBacks.feed }),
  z.strictObject({ ...backBase, ...familyBacks.cradle }),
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
export type BackPart = z.infer<typeof BackPartSchema>;
