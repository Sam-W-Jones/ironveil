import { it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import { BOSSES, duel } from './bossDuel';
import { playFight } from './fightBot';

/** Which fights go past 120 seconds with the plain bot, over many seeds: every plain and elite fight, and each boss in its own room. */
declare const process: { readonly env: Readonly<Record<string, string | undefined>> };
const SEEDS = Number(process.env.SEEDS ?? 20);

it('ends', () => {
  const content = loadBuiltInContent();
  const lines: string[] = [];
  for (const [sector, def] of content.sectors.entries()) {
    for (const id of [...def.encounters.fight, ...def.encounters.elite]) {
      const fight = content.encounters.get(id)!;
      const played = Array.from({ length: SEEDS }, (_, i) =>
        playFight(content, sector, fight, 2000 + i),
      );
      const slow = played.filter((p) => p.seconds > 120 || p.timedOut);
      const most = Math.max(...played.map((p) => p.seconds));
      if (slow.length > 0 || most > 90)
        lines.push(
          `s${sector} ${id}: longest ${most.toFixed(0)}s, ${slow.length}/${SEEDS} past 120s, ${played.filter((p) => p.timedOut).length} timed out`,
        );
    }
  }
  for (const { id } of BOSSES) {
    for (const level of [0, 8]) {
      for (const build of ['start', 'heavy']) {
        const r = Array.from({ length: SEEDS }, (_, i) =>
          duel(content, {
            boss: id,
            level,
            build,
            seed: 3000 + i,
            player: 'bot',
            mend: true,
            limit: 200,
          }),
        );
        const slow = r.filter((x) => x.seconds > 120 || x.timedOut);
        lines.push(
          `boss ${id} L${level} ${build}: longest ${Math.max(...r.map((x) => x.seconds)).toFixed(0)}s, ${slow.length}/${SEEDS} past 120s, ${r.filter((x) => x.timedOut).length} timed out ${r
            .flatMap((x) => x.notes)
            .slice(0, 2)
            .join('|')}`,
        );
      }
    }
  }
  console.log('\n' + lines.join('\n'));
});
