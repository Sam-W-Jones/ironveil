import { it } from 'vitest';
import type { EncounterDef, TraitDef } from '../../src/data/schemas';
import { loadBuiltInContent, playFight } from './fightBot';

/**
 * `npm run balance:pairs` (plan, Phase 10): how much harder two traits make an
 * enemy than one, to see which pairs elites.json should forbid. Each kind of
 * enemy is played alone in a fight, plain, with each trait, and with each
 * pair, in the Deep Floor's build. A pair is played as one trait that
 * multiplies the two (which is what two traits do), so it shows no second
 * sign. It prints seconds to win and hits taken, means over SEEDS (8).
 */

declare const process: { readonly env: Readonly<Record<string, string | undefined>> };
const SEEDS = Number(process.env.SEEDS ?? 8);
const KINDS = (process.env.KINDS ?? 'husk,ram,bulwark,mortar,sentry,lancer').split(',');
const SECTOR = 2;

const mean = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

/** One trait that does what two do together. */
function both(a: TraitDef, b: TraitDef): TraitDef {
  return {
    ...a,
    id: `${a.id}+${b.id}`,
    healthScale: a.healthScale * b.healthScale,
    speedScale: a.speedScale * b.speedScale,
    cooldownScale: a.cooldownScale * b.cooldownScale,
    burst: a.burst ?? b.burst,
    notWith: [],
  };
}

it('plays the pairs', () => {
  const content = loadBuiltInContent();
  const traits = [...content.elites.values()];
  const elites = content.elites as Map<string, TraitDef>;
  const lines: string[] = ['kind        trait                      s    hits'];
  for (const kind of KINDS) {
    const def = content.enemies.get(kind)!;
    const options: { name: string; trait: TraitDef | null }[] = [{ name: 'plain', trait: null }];
    for (const a of traits) {
      options.push({ name: a.id, trait: a });
      for (const b of traits)
        if (a.id < b.id) options.push({ name: `${a.id}+${b.id}`, trait: both(a, b) });
    }
    for (const { name, trait } of options) {
      if (trait) elites.set(trait.id, trait);
      const fight: EncounterDef = {
        id: 'pairs',
        kinds: ['fight'],
        sectors: [],
        grade: 1,
        waves: [{ enemies: [{ enemyId: kind, count: 2, ...(trait ? { elite: trait.id } : {}) }] }],
      };
      const played = Array.from({ length: SEEDS }, (_, i) =>
        playFight(content, SECTOR, fight, 500 + i),
      );
      lines.push(
        `${def.id.padEnd(11)} ${name.padEnd(24)} ${mean(played.map((p) => p.seconds))
          .toFixed(1)
          .padStart(6)} ${mean(played.map((p) => p.hits))
          .toFixed(1)
          .padStart(6)}`,
      );
    }
  }
  console.log(`\n${lines.join('\n')}`);
});
