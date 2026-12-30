import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import type { EncounterDef } from '../../src/data/schemas';
import { Rng } from '../../src/sim/rng';
import { loadBuiltInContent, playFight } from './fightBot';

/**
 * `npm run balance:fights` (plan, Phase 8, task 2): plays every plain and
 * elite fight of each sector many times with the run bot, and writes how long
 * each took and how many hits the mech took to the file OUT. A fight that
 * leaves things open is played as several of its outcomes. Environment: OUT
 * (a JSON file), SEEDS (per outcome, 6), OUTCOMES (most outcomes of one fight,
 * 8), ONLY (a comma list of fight ids).
 */

declare const process: { readonly env: Readonly<Record<string, string | undefined>> };

const SEEDS = Number(process.env.SEEDS ?? 6);
const OUTCOMES = Number(process.env.OUTCOMES ?? 8);
const ONLY = process.env.ONLY?.split(',');
const OUT = process.env.OUT ?? '/tmp/fights.json';

/** A fight's name for one outcome, as `husk2+gnat3 | husk4`. */
export const nameOf = (fight: EncounterDef): string =>
  fight.waves
    .map((wave) => wave.enemies.map((e) => `${e.enemyId}${e.count}`).join('+'))
    .join(' | ');

/** Every outcome of a fight if there are few, or some spread of them: the fewest, the most, and drawn ones. */
export function outcomesOf(fight: EncounterDef, most: number): EncounterDef[] {
  const entries = fight.waves.flatMap((wave, w) => wave.enemies.map((e, n) => ({ w, n, e })));
  const choices = entries.map(({ e }) =>
    [e.enemyId, ...(e.or ?? [])].flatMap((enemyId) =>
      Array.from({ length: (e.upTo ?? e.count) - e.count + 1 }, (_, k) => ({
        enemyId,
        count: e.count + k,
      })),
    ),
  );
  const total = choices.reduce((n, list) => n * list.length, 1);
  const rng = new Rng(7);
  const picks = new Set<string>();
  const wanted = Math.min(total, most);
  const first = (pick: (list: unknown[]) => number): number[] => choices.map((list) => pick(list));
  picks.add(first(() => 0).join());
  picks.add(first((list) => list.length - 1).join());
  while (picks.size < wanted) picks.add(choices.map((list) => rng.int(0, list.length - 1)).join());
  return [...picks].slice(0, wanted).map((key) => {
    const at = key.split(',').map(Number);
    const waves = fight.waves.map((wave, w) => ({
      ...wave,
      enemies: wave.enemies.map((e, n) => {
        const { enemyId, count } =
          choices[entries.findIndex((x) => x.w === w && x.n === n)][
            at[entries.findIndex((x) => x.w === w && x.n === n)]
          ];
        return { enemyId, count, ...(e.elite ? { elite: e.elite } : {}) };
      }),
    }));
    return { ...fight, waves };
  });
}

it('plays the fights', () => {
  const content = loadBuiltInContent();
  const rows: unknown[] = [];
  for (const [sector, def] of content.sectors.entries()) {
    for (const kind of ['fight', 'elite'] as const) {
      for (const id of def.encounters[kind]) {
        if (ONLY && !ONLY.includes(id)) continue;
        const fight = structuredClone(content.encounters.get(id)!);
        const runs = outcomesOf(fight, OUTCOMES).map((outcome) => {
          const played = Array.from({ length: SEEDS }, (_, i) =>
            playFight(content, sector, outcome, 1000 + i),
          );
          return {
            outcome: nameOf(outcome),
            seconds: played.map((p) => p.seconds),
            hits: played.map((p) => p.hits),
            timedOut: played.filter((p) => p.timedOut).length,
          };
        });
        (content.encounters as Map<string, EncounterDef>).set(id, fight);
        rows.push({ sector, id, kind, grade: fight.grade, runs });
        console.log(`${sector} ${id} ${runs.length} outcomes`);
      }
    }
  }
  writeFileSync(OUT, JSON.stringify(rows));
});
