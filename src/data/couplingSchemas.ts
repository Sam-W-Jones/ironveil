import * as z from 'zod';
import { FamilySchema } from './families';

/**
 * The shape of couplings.json (Phase 12): pairs of parts that do something
 * together. While both are fitted and working, each has the fields its side
 * sets laid over its own, as an upgrade's are.
 */

/**
 * One of the two: a plain part, by id and whatever has been made of it, any arm
 * of a kind, or any part whose shots or blows burst.
 */
const SideSchema = z
  .strictObject({
    part: z.string().min(1).optional(),
    family: FamilySchema.optional(),
    bursts: z.literal(true).optional(),
    set: z.record(z.string(), z.json()).default({}),
  })
  .refine(
    ({ part, family, bursts }) =>
      [part, family, bursts].filter((each) => each !== undefined).length === 1,
    { path: ['part'], message: 'a side is a part, a family or what bursts, and only one of them' },
  );
export type CouplingSide = z.infer<typeof SideSchema>;

export const CouplingDefSchema = z
  .strictObject({
    id: z.string().regex(/^[a-z]+$/),
    name: z.string().regex(/^[A-Z][a-z -]+$/),
    /** What the two do together, in one line for the bay and the codex. */
    line: z.string().min(1).max(110),
    parts: z.tuple([SideSchema, SideSchema]),
  })
  .refine(({ parts }) => parts.some(({ set }) => Object.keys(set).length > 0), {
    path: ['parts'],
    message: 'a coupling sets something',
  });
export type CouplingDef = z.infer<typeof CouplingDefSchema>;
