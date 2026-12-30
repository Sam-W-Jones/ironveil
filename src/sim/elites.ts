import type { EnemyDef, TraitDef } from '../data/schemas';

/**
 * Whether a trait would change anything about an enemy: a swift one that
 * never moves is no elite. An encounter that names a trait is checked for
 * this when it loads, and 'any' picks only from those that suit.
 */
export const suits = (trait: TraitDef, def: EnemyDef): boolean =>
  trait.healthScale > 1 ||
  trait.cooldownScale < 1 ||
  trait.burst !== undefined ||
  (trait.speedScale > 1 && def.moveSpeed > 0 && def.move.kind !== 'stand');
