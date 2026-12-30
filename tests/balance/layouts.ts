import { it } from 'vitest';
import { fightRooms, TURNS, turnName } from '../unit/layoutKit';
import { fightsOf, playLayout, sectorOf, type LayoutFight } from '../unit/layoutPlay';

/**
 * Each layout, as the run bot plays it (plan, Phase 9): for every way of
 * turning it, some fights of its sector, a few seeds each. It prints how long
 * the fights took and how often the bot was hit, and marks a layout that
 * is far from the rest of its sector (more than half as much again), which
 * is one to look at again. SEEDS is how many seeds (3 when left out), FIGHTS how many fights of the sector (3).
 */

declare const process: { readonly env: Readonly<Record<string, string | undefined>> };
const SEEDS = Number(process.env.SEEDS ?? 3);
const FIGHTS = Number(process.env.FIGHTS ?? 3);

const mean = (values: readonly number[]): number =>
  values.reduce((sum, value) => sum + value, 0) / Math.max(1, values.length);
const median = (values: readonly number[]): number =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? NaN;

/** The longest an enemy that walks stood in one spot with no clear line to you, and which kind: a mortar does so on purpose. */
function longestBlind(played: readonly LayoutFight[]): string {
  const worst = played.reduce((a, b) => (b.enemyBlind > a.enemyBlind ? b : a));
  return `${worst.enemyBlind.toFixed(1)} s ${worst.enemyBlindId}`;
}

it('plays every layout, turned each way', () => {
  const rows: {
    id: string;
    sector: number;
    seconds: number;
    hits: number;
    deaths: number;
    still: number;
    blind: string;
    slow: number;
  }[] = [];
  for (const { id } of fightRooms) {
    const sector = sectorOf(id);
    const played: LayoutFight[] = [];
    for (const turn of TURNS) {
      for (const encounter of fightsOf(sector, FIGHTS)) {
        for (let seed = 0; seed < SEEDS; seed++)
          played.push(playLayout(id, turn, encounter, 11 + seed));
      }
    }
    const byTurn = TURNS.map((turn) =>
      mean(played.filter((p) => p.turn === turn && p.cleared).map((p) => p.seconds)),
    );
    rows.push({
      id,
      sector,
      seconds: mean(played.filter((p) => p.cleared).map((p) => p.seconds)),
      hits: mean(played.map((p) => p.hits)),
      deaths: played.filter((p) => p.died).length / played.length,
      still: Math.max(...played.map((p) => Math.max(p.enemyStill, p.botStill))),
      blind: longestBlind(played),
      slow: Math.max(...byTurn) / Math.min(...byTurn),
    });
  }
  const line = (cells: (string | number)[]): string =>
    cells
      .map((cell) => String(typeof cell === 'number' ? cell.toFixed(1) : cell).padEnd(19))
      .join('');
  console.log(
    line([
      'layout',
      'sector',
      'seconds',
      'hits',
      'deaths',
      'longest still',
      'longest blind',
      'turns, slow/fast',
      '',
    ]),
  );
  for (const sector of [0, 1, 2]) {
    const here = rows.filter((row) => row.sector === sector);
    const [seconds, hits] = [median(here.map((r) => r.seconds)), median(here.map((r) => r.hits))];
    for (const row of here) {
      const far = (value: number, of: number): boolean => value > of * 1.5 || value < of / 1.5;
      const marks = [far(row.seconds, seconds) ? 'SECONDS' : '', far(row.hits, hits) ? 'HITS' : ''];
      console.log(
        line([
          row.id,
          row.sector,
          row.seconds,
          row.hits,
          row.deaths,
          row.still,
          row.blind,
          row.slow,
          marks.join(' '),
        ]),
      );
    }
    console.log(line([`median of sector ${sector}`, '', seconds, hits]));
  }
  void turnName;
}, 3_600_000);
