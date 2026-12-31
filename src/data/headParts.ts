import * as z from 'zod';
import { servesSchema } from './families';
import { familyHeads, headUpgrades } from './headSchemas';
import { FORM_IDS, FRAME_IDS } from './modelIds';
import { dress, partBase, powerDraw, weight } from './partBase';
import { intakeFields } from './strangeSchemas';

/** The heads of parts.json, by what each does. What Phase 12 added to them is in headSchemas.ts. */

/** What every head has. Each names its behaviour, with that behaviour's numbers. */
const headBase = {
  ...partBase,
  slot: z.literal('head'),
  powerDraw,
  weight,
  /** Added in Phase 12: the kinds of arm it works with, for a head that works with some. */
  serves: servesSchema,
  /** What it does with none of them fitted, for the refit screen. */
  alone: z.string().min(1).optional(),
  /** The head it is drawn as: a body's own, or one with a shape of its own. */
  model: z.union([
    z.strictObject({ frame: z.enum(FRAME_IDS), dress }),
    z.strictObject({ form: z.enum(FORM_IDS) }),
  ]),
};

/** A head: it shows you something, or changes how a fight pays. */
export const HeadPartSchema = z.discriminatedUnion('behaviour', [
  z.strictObject({
    ...headBase,
    /** Shows where each enemy's next pattern will go, before it fires. */
    behaviour: z.literal('scanner'),
    /** How long before an enemy's next pattern starts the scanner shows it. */
    warnMs: z.number().min(0),
    ...headUpgrades.scanner,
  }),
  z.strictObject({
    ...headBase,
    /** Bends your bullets toward enemies. Shells, which are thrown, fly as they were. */
    behaviour: z.literal('tracker'),
    /** How far each bullet may turn, in degrees a second, on top of its pattern's own homing. */
    homing: z.number().min(0),
    ...headUpgrades.tracker,
  }),
  z.strictObject({
    ...headBase,
    /** More salvage, and better. */
    behaviour: z.literal('prospector'),
    /** Every chance of a part is this many times as good. */
    dropScale: z.number().min(0),
    /** The odds of each tier are this many times those of the tier below it, against what loot.json says. */
    tierScale: z.number().min(0),
    ...headUpgrades.prospector,
  }),
  z.strictObject({
    ...headBase,
    /** A kill takes heat off your arms. */
    behaviour: z.literal('coolant'),
    heatPerKill: z.number().min(0),
    ...headUpgrades.coolant,
  }),
  z.strictObject({
    ...headBase,
    /** Shows phantoms plainly, and the way every enemy bullet is going. */
    behaviour: z.literal('sight'),
    /** How much of each bullet's way is drawn: where it goes in this long. */
    pathMs: z.number().positive(),
  }),
  z.strictObject({ ...headBase, ...familyHeads.laser }),
  z.strictObject({ ...headBase, ...familyHeads.director }),
  z.strictObject({ ...headBase, ...familyHeads.near }),
  z.strictObject({ ...headBase, ...familyHeads.pyrometer }),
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
export type HeadPart = z.infer<typeof HeadPartSchema>;
