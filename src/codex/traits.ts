import type { Content } from '../data/content';
import type { EnemyDef, TraitDef } from '../data/schemas';
import { suits } from '../sim/elites';

/** One elite trait as an enemy's page tells it: its name, then its sign and what it does. */
export interface TraitNote {
  readonly label: string;
  readonly text: string;
}

/**
 * How each trait looks on the field: a shape and a motion, never a colour of
 * its own. A trait without a sign here still has its effects told.
 */
const SIGNS: Readonly<Record<string, string>> = {
  plated: 'A thick double ring.',
  overcharged: 'A crackling ring.',
  swift: 'Streaks behind it.',
  volatile: 'A broken ring that beats faster as its health falls.',
};

const percent = (share: number): string => `${Math.round(share * 100)}%`;
const times = (n: number): string => String(Math.round(n * 10) / 10);

/** What a trait does, from its numbers in elites.json. */
function effects(trait: TraitDef, content: Content): string[] {
  const { healthScale, speedScale, cooldownScale, burst } = trait;
  const told: string[] = [];
  if (healthScale > 1) told.push(`${times(healthScale)} times the health`);
  if (speedScale < 1) told.push(`${percent(speedScale)} of the speed`);
  if (speedScale > 1) told.push(`${percent(speedScale - 1)} faster`);
  if (cooldownScale < 1) told.push(`fires ${times(1 / cooldownScale)} times as often`);
  if (burst !== undefined) {
    const shots = content.patterns.get(burst)?.bulletsPerVolley;
    told.push(`bursts into ${shots ?? 'a ring of'} bullets when it dies`);
  }
  return told;
}

/** The traits that could make `enemy` an elite, told for its page. None for a boss, which is never one. */
export function traitNotes(enemy: EnemyDef, content: Content): TraitNote[] {
  if (enemy.rank !== 'common') return [];
  return [...content.elites.values()]
    .filter((trait) => suits(trait, enemy))
    .map((trait) => {
      const [first = '', ...rest] = effects(trait, content);
      const said = [first.charAt(0).toUpperCase() + first.slice(1), ...rest].join(', ');
      return {
        label: trait.name,
        text: [SIGNS[trait.id], said && `${said}.`].filter(Boolean).join(' '),
      };
    });
}
