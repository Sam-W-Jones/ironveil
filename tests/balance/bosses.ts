import { it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import { BOSSES, duel, type DuelResult } from './bossDuel';
import type { SkillId } from './skills';

/**
 * `npm run balance:bosses`: each boss fought alone in its own room by the
 * pilot (or the plain bot), and a line for each: wins, seconds, hits taken,
 * fights past 120 s, and the attacks that hurt most. Environment, all
 * optional: BOSSES, BUILDS (start,light,heavy), LEVELS, PLAYERS (newcomer,
 * practised, good, bot), SEEDS (20), MEND=1 to mend the armour each step.
 */
declare const process: { readonly env: Readonly<Record<string, string | undefined>> };
const list = (name: string, fallback: string): string[] =>
  (process.env[name] ?? fallback).split(',');
const SEEDS = Number(process.env.SEEDS ?? 20);
const mean = (v: readonly number[]): number =>
  v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN;

it('fights each boss', () => {
  const content = loadBuiltInContent();
  const lines = ['boss         build level player     won  secs   hits  slow(>120s) notes'];
  for (const boss of list('BOSSES', BOSSES.map((b) => b.id).join(','))) {
    for (const level of list('LEVELS', '0').map(Number)) {
      for (const build of list('BUILDS', 'start')) {
        for (const player of list('PLAYERS', 'good') as (SkillId | 'bot')[]) {
          const r: DuelResult[] = [];
          for (let seed = 1; seed <= SEEDS; seed++)
            r.push(
              duel(content, { boss, level, build, seed, player, mend: process.env.MEND === '1' }),
            );
          const wins = r.filter((x) => x.won);
          const notes = [...new Set(r.flatMap((x) => x.notes))].slice(0, 3).join(' | ');
          const total: Record<string, number> = {};
          for (const x of r)
            for (const [k, v] of Object.entries(x.labels)) total[k] = (total[k] ?? 0) + v;
          const by = Object.entries(total)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5)
            .map(([k, v]) => `${k}=${(v / r.length).toFixed(2)}`)
            .join(', ');
          lines.push(
            `${boss.padEnd(12)} ${build.padEnd(6)} ${level} ${String(player).padEnd(10)} ${wins.length}/${r.length} ${mean(
              r.map((x) => x.seconds),
            )
              .toFixed(1)
              .padStart(6)} ${mean(r.map((x) => x.hits))
              .toFixed(1)
              .padStart(
                6,
              )} ${r.filter((x) => x.seconds > 120 || x.timedOut).length} ${notes}\n      pips/fight: ${by}`,
          );
        }
      }
    }
  }
  console.log(`\n${lines.join('\n')}`);
});
