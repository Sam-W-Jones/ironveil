import type { Cell } from './pilotStats';

/** The short tables `npm run balance:pilot` prints. Every figure is in the JSON as well. */

const f = (x: number, digits = 1): string => (Number.isFinite(x) ? x.toFixed(digits) : '-');
const pad = (text: string, width: number): string => text.padStart(width);

function table(title: string, head: string[], rows: string[][]): string {
  const widths = head.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
  const line = (r: string[]): string =>
    r.map((c, i) => (i === 0 ? c.padEnd(widths[i]) : pad(c, widths[i]))).join('  ');
  return [`\n${title}`, line(head), ...rows.map(line)].join('\n');
}

const rowsOf = (all: readonly Cell[], mode: string) => [
  ...new Set(all.filter((c) => c.mode === mode).map((c) => `${c.skill} ${c.level}`)),
];
const find = (all: readonly Cell[], mode: string, key: string, build: string): Cell | undefined =>
  all.find((c) => c.mode === mode && `${c.skill} ${c.level}` === key && c.build === build);

export function tables(all: readonly Cell[]): string {
  const out: string[] = [];
  for (const mode of [...new Set(all.map((c) => c.mode))]) {
    const keys = rowsOf(all, mode);
    const builds = [...new Set(all.filter((c) => c.mode === mode).map((c) => c.build))].sort(
      (a, b) => (a === 'all' ? 1 : b === 'all' ? -1 : a.localeCompare(b)),
    );
    const cols = (pick: (c: Cell) => string): string[][] =>
      keys.map((k) => [
        k.replace(' ', ' L'),
        ...builds.map((b) => {
          const c = find(all, mode, k, b);
          return c ? pick(c) : '-';
        }),
      ]);
    const head = ['skill level', ...builds];
    out.push(
      table(
        `[${mode}] wins / runs`,
        head,
        cols((c) => `${c.wins}/${c.runs}`),
      ),
    );
    out.push(
      table(
        `[${mode}] minutes a run, median (won runs, mean)`,
        head,
        cols((c) => `${f(c.minutes.p50)} (${f(c.wonMinutes.mean)})`),
      ),
    );
    const pooled = all.filter((c) => c.mode === mode && c.build === 'all');
    out.push(
      table(
        `[${mode}] boss seconds, mean (hits taken, mean) (fights)`,
        ['skill level', 'sector 1', 'sector 2', 'sector 3'],
        pooled.map((c) => [
          `${c.skill} L${c.level}`,
          ...[0, 1, 2].map((s) => {
            const b = c.boss[s];
            return b ? `${f(b.seconds.mean)} (${f(b.hits.mean, 2)}) (${b.seconds.n})` : '-';
          }),
        ]),
      ),
    );
    out.push(
      table(
        `[${mode}] fights past 90 s, a run: parts found, fitted, upgraded, and scrap left; a fighting minute: locks, burns, dashes, near misses`,
        [
          'skill level',
          'over 90',
          'of',
          'found',
          'fitted',
          'upgraded',
          'scrap',
          'locks',
          'burns',
          'dashes',
          'near',
        ],
        pooled.map((c) => [
          `${c.skill} L${c.level}`,
          String(c.over90),
          String(c.fights),
          f(c.found.mean),
          f(c.fitted.mean),
          f(c.upgraded.mean),
          f(c.scrap.mean),
          f(c.perMinute.locks),
          f(c.perMinute.burns),
          f(c.perMinute.dashes),
          f(c.perMinute.grazes),
        ]),
      ),
    );
    out.push(ends(pooled), damage(pooled), arms(pooled));
  }
  return out.join('\n');
}

function ends(pooled: readonly Cell[]): string {
  const rows: string[][] = [];
  for (const c of pooled) {
    const lost = Object.entries(c.ends).sort((a, b) => b[1] - a[1]);
    const total = lost.reduce((n, [, k]) => n + k, 0);
    const bySector = [1, 2, 3].map((s) =>
      lost.filter(([k]) => k.startsWith(`${s} `)).reduce((n, [, k]) => n + k, 0),
    );
    const top = lost
      .slice(0, 3)
      .map(([k, n]) => `${k} x${n}`)
      .join('; ');
    rows.push([`${c.skill} L${c.level}`, String(total), ...bySector.map(String), top]);
  }
  return table(
    'where runs that were not won ended: runs, by sector 1 2 3, and the fights that ended most',
    ['skill level', 'ended', 's1', 's2', 's3', 'most'],
    rows,
  );
}

function damage(pooled: readonly Cell[]): string {
  const label = pooled.find((c) => c.level === 0) ?? pooled[0];
  const skills = pooled.filter((c) => c.level === label?.level);
  const names = new Set<string>();
  for (const c of skills) for (const k of Object.keys(c.damage)) names.add(k);
  const order = [...names]
    .sort((a, b) => skills.reduce((n, c) => n + (c.damage[b] ?? 0) - (c.damage[a] ?? 0), 0))
    .slice(0, 14);
  return table(
    `pips lost in a fighting minute, by enemy and attack (level ${label?.level})`,
    ['enemy attack', ...skills.map((c) => c.skill)],
    order.map((k) => [k, ...skills.map((c) => f(c.damage[k] ?? 0, 2))]),
  );
}

function arms(pooled: readonly Cell[]): string {
  const rows: string[][] = [];
  for (const c of pooled) {
    const armEntries = Object.entries(c.worn).filter(
      ([k]) => k.startsWith('leftArm') || k.startsWith('rightArm'),
    );
    const total = armEntries.reduce((n, [, k]) => n + k, 0);
    const shares = new Map<string, number>();
    for (const [k, n] of armEntries)
      shares.set(k.split(' ')[1], (shares.get(k.split(' ')[1]) ?? 0) + n);
    const top = [...shares]
      .sort((a, b) => b[1] - a[1])
      .map(([id, n]) => `${id} ${f((100 * n) / Math.max(1, total), 0)}%`)
      .join(', ');
    rows.push([`${c.skill} L${c.level}`, `${c.reached}/${c.runs}`, top]);
  }
  return table(
    "arms worn at the last boss: runs that got there, and each arm's share of arms worn",
    ['skill level', 'there', 'share'],
    rows,
  );
}
