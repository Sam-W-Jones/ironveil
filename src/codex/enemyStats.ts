import { fmt, type BayRow } from '../bay/bayStats';
import type { Content } from '../data/content';
import { everyAttack, everyRun, type EnemyDef } from '../data/schemas';

/** The numbers a page of the codex shows: the bay's rows, with nothing to compare them with. */
export type CodexRow = Pick<BayRow, 'label' | 'text' | 'share'>;

interface Stat {
  readonly label: string;
  /** The value, or null for an enemy that has no such thing, which has no such row. */
  readonly value: (enemy: EnemyDef, content: Content) => number | null;
}

/** The armour pips the hardest of its hits takes, by touch or by anything it fires. */
function worstHit(enemy: EnemyDef, { patterns }: Content): number {
  const fired = (id: string): number => {
    const pattern = patterns.get(id);
    if (!pattern) return 0;
    const { lob, damage, burst } = pattern;
    return Math.max(lob ? lob.landDamage : damage, burst === undefined ? 0 : fired(burst));
  };
  const hits = everyAttack(enemy).map((attack) => {
    if (attack.kind === 'charge') return attack.burst === undefined ? 0 : fired(attack.burst);
    if (attack.kind === 'summon') return 0;
    return Math.max(fired(attack.patternId), attack.stamp?.damage ?? 0);
  });
  const runs = everyRun(enemy).map(({ contactDamage, trail }) =>
    Math.max(contactDamage, trail ? fired(trail.patternId) : 0),
  );
  return Math.max(enemy.contactDamage, ...hits, ...runs);
}

/** From the most to the least telling. Labels are at most 13 letters, to fit their column. */
const STATS: readonly Stat[] = [
  { label: 'Health', value: ({ health }) => health },
  { label: 'Speed, px/s', value: ({ moveSpeed }) => moveSpeed },
  { label: 'Hit, pips', value: worstHit },
  { label: 'Plate arc, °', value: ({ plate }) => plate?.arcDeg ?? null },
  { label: 'Shields, px', value: ({ aura }) => aura?.radius ?? null },
  { label: 'Phases', value: ({ rank, phases }) => (rank === 'boss' ? phases.length + 1 : null) },
];

/** The rows for one enemy. Each bar is full at the highest of its rank, since a boss's health would leave no bar for the rest. */
export function enemyRows(enemy: EnemyDef, content: Content): CodexRow[] {
  const peers = [...content.enemies.values()].filter(({ rank }) => rank === enemy.rank);
  return STATS.flatMap(({ label, value: read }) => {
    const value = read(enemy, content);
    if (value === null) return [];
    const top = Math.max(...peers.map((peer) => read(peer, content) ?? 0));
    return [{ label, text: fmt(value), share: top > 0 ? value / top : 0 }];
  });
}
