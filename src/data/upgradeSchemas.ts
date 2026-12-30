import * as z from 'zod';

/**
 * The shape of src/data/upgrades (Phase 12): what each upgrade sets on the part it
 * is for. A part with one is made whole from the plain or modified part, and
 * then goes through the same checks as any in parts.json, so what is written
 * here need only have the right names. src/data/upgrades.ts does the making.
 */

/** Fields laid over a part's own, as deep as they go. A null takes a field away. */
const FieldsSchema = z.record(z.string(), z.json());

export const UpgradeDefSchema = z
  .strictObject({
    /** One lower-case word: it ends the id of every part made with it, so no two upgrades share one. */
    id: z.string().regex(/^[a-z]+$/),
    /** The plain part it is for. */
    part: z.string().min(1),
    /** What it is called, as a sentence begins: short enough to stand beside its price in the bay. */
    name: z
      .string()
      .regex(/^[A-Z][a-z -]+$/)
      .max(18),
    /**
     * What it does, in one line the bay and the codex show. Its numbers must be
     * true of the fields, and it may take two rows of a small window at most.
     */
    line: z.string().min(1).max(90),
    /** What it sets on the part. */
    set: FieldsSchema.default({}),
    /** What it sets on the pattern the part fires, for a gun. */
    pattern: FieldsSchema.default({}),
  })
  .refine(({ set, pattern }) => Object.keys(set).length + Object.keys(pattern).length > 0, {
    path: ['set'],
    message: 'an upgrade sets something',
  })
  .refine(({ set }) => !('takes' in set) && !('tier' in set), {
    path: ['set'],
    message: 'an upgrade leaves the tier, and what each slot takes, as they are',
  });
export type UpgradeDef = z.infer<typeof UpgradeDefSchema>;
