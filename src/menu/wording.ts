import type { EnemyDef } from '../data/schemas';

/** An enemy as a sentence names it: a boss by "the", the rest by "a" or "an". */
export function enemyName({ name, rank }: Pick<EnemyDef, 'name' | 'rank'>): string {
  if (rank === 'boss') return `the ${name}`;
  return `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;
}
