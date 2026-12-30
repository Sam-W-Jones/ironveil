import { it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { repairAll } from '../../src/sim/armour';
import { createWorld } from '../../src/sim/world';
import { playRun, type FightRecord } from '../unit/runBot';

/**
 * `npm run balance:threat` (plan, Phase 10): the run bot plays each threat
 * level with each build. Twice: once with its armour mended every step, so it
 * is never put out and shows what a level costs in damage taken, time and
 * long fights; and once as it is, to see how far it gets. Environment: LEVELS
 * (comma list, 0,2,4,6,8), BUILDS (start,heavy) and RUNS (a number of
 * seeds, 16). The bot does not dash or use its back part, so what it says is
 * how levels compare, not how a person fares.
 */

declare const process: { readonly env: Readonly<Record<string, string | undefined>> };

const LEVELS = (process.env.LEVELS ?? '0,2,4,6,8').split(',').map(Number);
const BUILDS = (process.env.BUILDS ?? 'start,heavy').split(',');
const SEEDS = Number(process.env.RUNS ?? 16);

const mean = (values: readonly number[]): number =>
  values.length === 0 ? NaN : values.reduce((sum, value) => sum + value, 0) / values.length;

function play(build: string, level: number, seed: number, immortal: boolean) {
  const content = loadBuiltInContent();
  const { slots } = content.builds.get(build)!;
  const world = createWorld({
    seed,
    tuning: defaultTuning(),
    content,
    mode: 'run',
    build: { ...slots },
    buildId: build,
    level,
  });
  const fights = playRun(world, {
    onStep: () => {
      if (immortal) repairAll(world.player.armour);
    },
  });
  return { world, fights };
}

it.each(BUILDS)('%s', (build) => {
  const lines = [
    `${build}, ${SEEDS} seeds   damage  minutes  fights  over 90 s  mean fight s  | as it is: won  rooms  minutes`,
  ];
  for (const level of LEVELS) {
    const damage: number[] = [];
    const minutes: number[] = [];
    const fights: FightRecord[] = [];
    const rooms: number[] = [];
    const real: number[] = [];
    let won = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const never = play(build, level, seed, true);
      damage.push(never.world.run!.stats.damageTaken);
      minutes.push(never.world.tick / 3600);
      fights.push(...never.fights);
      const hurt = play(build, level, seed, false);
      const { run } = hurt.world;
      if (run!.ended === 'won') won += 1;
      rooms.push(run!.stats.roomsCleared);
      real.push(hurt.world.tick / 3600);
    }
    const slow = fights.filter(({ seconds }) => seconds > 90).length;
    lines.push(
      [
        `level ${level}`.padEnd(18),
        mean(damage).toFixed(1).padStart(7),
        mean(minutes).toFixed(1).padStart(8),
        String(fights.length).padStart(7),
        String(slow).padStart(10),
        mean(fights.map(({ seconds }) => seconds))
          .toFixed(1)
          .padStart(13),
        '|',
        `${won}/${SEEDS}`.padStart(10),
        mean(rooms).toFixed(1).padStart(6),
        mean(real).toFixed(1).padStart(8),
      ].join(' '),
    );
  }
  console.log(`\n${lines.join('\n')}`);
});
