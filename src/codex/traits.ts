import type { Content } from '../data/content';
import type { EnemyDef, TraitDef } from '../data/schemas';
import { suits } from '../sim/elites';

/** One elite trait as an enemy's page tells it: its name, then its sign and what it does. */
export interface TraitNote {
  readonly label: string;
  readonly text: string;
}

/** Each sign in words: a shape and a motion on the floor, never a colour of its own. */
const SIGNS: Readonly<Record<TraitDef['sign'], string>> = {
  doubleRing: 'A thick double ring.',
  crackle: 'A crackling ring.',
  streaks: 'Streaks behind it.',
  heartbeat: 'A broken ring that beats faster as its health falls.',
};

const percent = (share: number): string => `${Math.round(share * 100)}%`;
const times = (n: number): string => String(Math.round(n * 10) / 10);

/** What a trait does, from its numbers in elites.json. */
function effects(trait: TraitDef, content: Content, moves: boolean): string[] {
  const { healthScale, speedScale, cooldownScale, burst } = trait;
  const told: string[] = [];
  if (healthScale > 1) told.push(`${times(healthScale)} times the health`);
  // A sentry stands still, so a share of a speed it has not got would say nothing true.
  if (speedScale < 1 && moves) told.push(`${percent(speedScale)} of the speed`);
  if (speedScale > 1 && moves) told.push(`${percent(speedScale - 1)} faster`);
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
      const [first = '', ...rest] = effects(
        trait,
        content,
        enemy.moveSpeed > 0 && enemy.move.kind !== 'stand',
      );
      const said = [first.charAt(0).toUpperCase() + first.slice(1), ...rest].join(', ');
      return {
        label: trait.name,
        text: `${SIGNS[trait.sign]} ${said}.`,
      };
    });
}

/**
 * Where an elite has two traits, as one line: the sectors that give two, and
 * the threat level from which every sector does. '' where none does.
 */
export function lateEliteNote(content: Content): string {
  const places = content.sectors
    .filter(({ eliteTraits }) => eliteTraits > 1)
    .map(({ name }) => name);
  const level = content.threats.findIndex(({ adds }) => (adds.eliteTraits ?? 1) > 1) + 1;
  const where = [
    ...(places.length > 0 ? [`in ${places.join(' and ')}`] : []),
    ...(level > 0 ? [`from threat level ${level} on, anywhere`] : []),
  ];
  return where.length > 0 ? `Late elites have two of these, ${where.join(', and ')}.` : '';
}
