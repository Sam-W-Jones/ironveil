import { it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent, type Content } from '../../src/data/content';
import { createWorld, type World } from '../../src/sim/world';
import { playRun, type FightRecord } from '../unit/runBot';

/**
 * The balance pass (plan, Phase 6): the run bot plays many seeds with each
 * starting build, and this prints how long rooms, bosses and runs took, how
 * many parts turned up, and where the bot fell when it could be hurt. RUNS
 * is how many seeds (30 when left out), and STRAIGHT=1 sends the bot for each boss by the shortest way.
 *
 * The bot does not dash, press Q or dodge well, so its times say more than
 * its deaths, and neither says whether a run is any fun.
 */

/** Node's own: its types are not among the project's. */
declare const process: { readonly env: Readonly<Record<string, string | undefined>> };

const SEEDS = Number(process.env.RUNS ?? 30);
/** STRAIGHT=1 sends the bot for each sector's boss by the shortest way, not through every room. */
const STRAIGHT = process.env.STRAIGHT === '1';

/** The value a share of the way up a list, once sorted. */
function at(values: readonly number[], share: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))] ?? NaN;
}

/** Whether a part is a plain one with a modifier. */
const isModded = (content: Content, id: string): boolean => 'mod' in (content.parts.get(id) ?? {});

const mean = (values: readonly number[]): string =>
  values.length === 0 ? '-' : (values.reduce((a, b) => a + b, 0) / values.length).toFixed(2);

const spread = (values: readonly number[]): string =>
  [0.05, 0.5, 0.95, 1].map((share) => at(values, share).toFixed(1).padStart(7)).join('');

function play(content: Content, build: string, seed: number, invulnerable: boolean) {
  const { slots } = content.builds.get(build)!;
  const options = { seed, tuning: defaultTuning(), content, mode: 'run', invulnerable } as const;
  const world = createWorld({ ...options, build: slots });
  const seen = new Set<number>();
  let found = 0;
  let modded = 0;
  let fitting = false;
  const fights = playRun(world, {
    straight: STRAIGHT,
    onStep: () => {
      for (const item of world.floor.items) {
        const { id } = item;
        if (seen.has(id)) continue;
        seen.add(id);
        // One that turns up while the bay is open is a part taken off.
        if (!fitting) found += 1;
        if (!fitting && isModded(content, item.partId)) modded += 1;
      }
      fitting = world.refit !== null;
    },
  });
  return { world, fights, parts: found, modded };
}

/** Whether a fight was its sector's boss. */
const isBoss = ({ encounterId }: FightRecord, { encounters, enemies }: Content): boolean =>
  JSON.stringify(encounters.get(encounterId))
    .split('"')
    .some((word) => enemies.get(word)?.rank === 'boss');

it.each([...loadBuiltInContent().builds.keys()])('%s', (build) => {
  const content = loadBuiltInContent();
  const minutes: number[] = [];
  const parts: number[] = [];
  const modded: number[] = [];
  const hurtBosses: FightRecord[] = [];
  const rooms: FightRecord[] = [];
  const bosses: FightRecord[] = [];
  const fell = new Map<string, number>();
  const lasted: number[] = [];
  const time = (world: World): number => world.tick / 3600;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const { world, fights, parts: found, modded: mods } = play(content, build, seed, true);
    minutes.push(time(world));
    parts.push(found);
    modded.push(mods);
    for (const fight of fights) (isBoss(fight, content) ? bosses : rooms).push(fight);
    const hurt = play(content, build, seed, false);
    hurtBosses.push(...hurt.fights.filter((fight) => isBoss(fight, content)));
    const { run } = hurt.world;
    const last = run!.map.rooms[run!.roomId]?.encounterId;
    const place = run!.ended === 'won' ? 'won' : `${run!.sector + 1} ${last ?? 'no fight'}`;
    fell.set(place, (fell.get(place) ?? 0) + 1);
    lasted.push(time(hurt.world));
  }
  const lines = [
    `${build}, ${SEEDS} seeds          5%    50%    95%   most`,
    `minutes a run       ${spread(minutes)}`,
    `parts found a run   ${spread(parts)}`,
    `modified, a run     ${spread(modded)}`,
  ];
  for (const sector of content.sectors.keys()) {
    const seconds = (from: readonly FightRecord[]): number[] =>
      from.filter((it) => it.sector === sector).map((it) => it.seconds);
    lines.push(`sector ${sector + 1}, a fight s  ${spread(seconds(rooms))}`);
    lines.push(`sector ${sector + 1}, its boss s ${spread(seconds(bosses))}`);
    const here = bosses.filter((it) => it.sector === sector);
    const worn = here.map((it) => it.worn.filter((id) => isModded(content, id)).length);
    lines.push(`sector ${sector + 1}, modified worn at its boss ${mean(worn)} of ${here.length}`);
    const hurt = hurtBosses.filter((it) => it.sector === sector);
    const hits = hurt.map((it) => it.hits);
    lines.push(
      `sector ${sector + 1}, boss when hurt: ${hurt.length} fights, ${mean(hits)} hits, ${mean(hurt.map((it) => it.seconds))} s`,
    );
  }
  const slow = [...rooms, ...bosses].filter((it) => it.seconds > 90);
  const names = [...new Set(slow.map((it) => it.encounterId))].join(', ');
  lines.push(`fights over 90 s: ${slow.length} of ${rooms.length + bosses.length} ${names}`);
  lines.push(`could be hurt, minutes${spread(lasted)}`);
  const falls = [...fell].sort((a, b) => b[1] - a[1]).slice(0, 8);
  lines.push(`where it ended: ${falls.map(([where, n]) => `${where} ×${n}`).join(', ')}`);
  console.log(`\n${lines.join('\n')}`);
});
