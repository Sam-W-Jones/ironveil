import type { Content } from '../data/content';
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

/** Whether two traits may be an elite's two: a trait can say, in elites.json, which it is never paired with. */
export const mayPair = (a: TraitDef, b: TraitDef): boolean =>
  a.id !== b.id && !a.notWith.includes(b.id) && !b.notWith.includes(a.id);

/** The traits that suit an enemy, in the order of elites.json. */
export const traitsThatSuit = (content: Content, def: EnemyDef): TraitDef[] =>
  [...content.elites.values()].filter((trait) => suits(trait, def));

/** Whether a kind of enemy can be made an elite at all: not a boss, and with a trait that suits it. */
export function canBeElite(content: Content, enemyId: string): boolean {
  const def = content.enemies.get(enemyId);
  return def !== undefined && def.rank !== 'boss' && traitsThatSuit(content, def).length > 0;
}
