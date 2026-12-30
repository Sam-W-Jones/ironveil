import * as z from 'zod';

/**
 * The kinds of arm (Phase 12). Every arm says which it is, and a head, a back
 * part or a coupling may work with a whole kind, so it works with every arm of
 * that kind there will ever be.
 */
export const FAMILIES = ['gun', 'beam', 'missile', 'shell', 'melee', 'drone', 'shield'] as const;
export const FamilySchema = z.enum(FAMILIES);
export type Family = z.infer<typeof FamilySchema>;

/** The kinds of arm a head or a back part works with. Those that work with any at all leave it out. */
export const servesSchema = z.array(FamilySchema).min(1).optional();
