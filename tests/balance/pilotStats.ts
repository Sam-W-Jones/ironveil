import type { RunRecord } from './pilotRun';

/** What is kept of many runs: counts and averages by build, skill, threat level and mode. */

export interface Spread {
  readonly mean: number;
  readonly p5: number;
  readonly p50: number;
  readonly p95: number;
  readonly n: number;
}

export interface Cell {
  readonly mode: string;
  readonly level: number;
  readonly skill: string;
  readonly build: string;
  readonly runs: number;
  readonly wins: number;
  readonly stuck: number;
  /** Minutes of every run, and of those that were won. */
  readonly minutes: Spread;
  readonly wonMinutes: Spread;
  /** Each sector's boss: seconds, hits taken, and how many fights. */
  readonly boss: readonly { readonly seconds: Spread; readonly hits: Spread }[];
  readonly fights: number;
  readonly over90: number;
  /** Where runs that were not won ended: `sector kind fight` and how many. */
  readonly ends: Record<string, number>;
  /** Pips lost in a fighting minute, by `enemy attack`. */
  readonly damage: Record<string, number>;
  readonly found: Spread;
  readonly fitted: Spread;
  readonly upgraded: Spread;
  /** Scrap left at the end. */
  readonly scrap: Spread;
  /** Parts worn when the last boss fight began, by slot and part, and how many runs got there. */
  readonly worn: Record<string, number>;
  readonly reached: number;
  /** A fighting minute's heat locks, burns, dashes and near misses. */
  readonly perMinute: {
    readonly locks: number;
    readonly burns: number;
    readonly dashes: number;
    readonly grazes: number;
  };
}

const mean = (xs: readonly number[]): number =>
  xs.length === 0 ? NaN : xs.reduce((a, b) => a + b, 0) / xs.length;

export function spread(values: readonly number[]): Spread {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (share: number): number =>
    sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))] ?? NaN;
  return { mean: mean(values), p5: at(0.05), p50: at(0.5), p95: at(0.95), n: values.length };
}

export function cellOf(
  runs: readonly RunRecord[],
  head: Pick<Cell, 'mode' | 'level' | 'skill' | 'build'>,
): Cell {
  const fights = runs.flatMap((r) => r.fights);
  const sectors = Math.max(3, ...fights.map((f) => f.sector + 1));
  const ends: Record<string, number> = {};
  const damage: Record<string, number> = {};
  const worn: Record<string, number> = {};
  let fightMinutes = 0;
  const sum = { locks: 0, burns: 0, dashes: 0, grazes: 0 };
  for (const r of runs) {
    fightMinutes += r.fightSteps / 3600;
    sum.locks += r.locks;
    sum.burns += r.burns;
    sum.dashes += r.dashes;
    sum.grazes += r.grazes;
    if (r.end) {
      const key = `${r.end.sector + 1} ${r.end.roomKind} ${r.end.encounterId || '-'}`;
      ends[key] = (ends[key] ?? 0) + 1;
    }
    for (const [label, pips] of Object.entries(r.damage))
      damage[label] = (damage[label] ?? 0) + pips;
    for (const [slot, id] of Object.entries(r.lastBoss ?? {}))
      if (id) worn[`${slot} ${id}`] = (worn[`${slot} ${id}`] ?? 0) + 1;
  }
  for (const label of Object.keys(damage)) damage[label] /= Math.max(1e-9, fightMinutes);
  const bosses = (s: number) => fights.filter((f) => f.boss && f.sector === s);
  const per = (n: number): number => n / Math.max(1e-9, fightMinutes);
  return {
    ...head,
    runs: runs.length,
    wins: runs.filter((r) => r.result === 'won').length,
    stuck: runs.filter((r) => r.result === 'stuck').length,
    minutes: spread(runs.map((r) => r.steps / 3600)),
    wonMinutes: spread(runs.filter((r) => r.result === 'won').map((r) => r.steps / 3600)),
    boss: Array.from({ length: sectors }, (_, s) => ({
      seconds: spread(bosses(s).map((f) => f.seconds)),
      hits: spread(bosses(s).map((f) => f.hits)),
    })),
    fights: fights.length,
    over90: fights.filter((f) => f.seconds > 90).length,
    ends,
    damage,
    found: spread(runs.map((r) => r.found)),
    fitted: spread(runs.map((r) => r.fitted)),
    upgraded: spread(runs.map((r) => r.upgraded)),
    scrap: spread(runs.map((r) => r.scrap)),
    worn,
    reached: runs.filter((r) => r.lastBoss).length,
    perMinute: {
      locks: per(sum.locks),
      burns: per(sum.burns),
      dashes: per(sum.dashes),
      grazes: per(sum.grazes),
    },
  };
}

/** Cells for every build, and for all builds together (named `all`). */
export function cells(records: readonly RunRecord[]): Cell[] {
  const keys = new Set(
    records.map((r) => `${r.straight ? 'bosses' : 'rooms'}|${r.level}|${r.skill}`),
  );
  const out: Cell[] = [];
  for (const key of [...keys].sort()) {
    const [mode, level, skill] = key.split('|');
    const here = records.filter(
      (r) => `${r.straight ? 'bosses' : 'rooms'}|${r.level}|${r.skill}` === key,
    );
    const builds = [...new Set(here.map((r) => r.build))];
    for (const build of builds) {
      out.push(
        cellOf(
          here.filter((r) => r.build === build),
          { mode, level: Number(level), skill, build },
        ),
      );
    }
    out.push(cellOf(here, { mode, level: Number(level), skill, build: 'all' }));
  }
  return out;
}
