import { it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { spawnBullet, stepBullets } from '../../src/sim/bullets';
import { buildBulletGrid } from '../../src/sim/grid';
import { stepGrazes } from '../../src/sim/graze';
import { findHit } from '../../src/sim/hits';
import { statsOf } from '../../src/sim/world';
import { createWorld } from '../../src/sim/world';
import { Rng } from '../../src/sim/rng';
import { STEPS_PER_SECOND } from '../../src/sim/time';
import { playRun } from '../unit/runBot';

/**
 * What the graze costs, and what it gives (plan, Phase 8): `npm run balance`
 * runs it with the rest. The first prints the time of one step's graze sweep
 * next to a step's other work on the same 2,000 bullets. The second plays the
 * bot, which can be hurt, and says how many near misses it gets a minute.
 */

declare const performance: { now(): number };
declare const process: { readonly env: Readonly<Record<string, string | undefined>> };

const BULLETS = 2000;

it('the cost of a sweep, with 2,000 bullets in the room', () => {
  const world = createWorld({ seed: 5, tuning: defaultTuning(), content: loadBuiltInContent() });
  world.enemies.length = 0;
  const { arena, enemyBullets: bullets } = world;
  const rng = new Rng(9);
  for (let n = 0; n < BULLETS; n++) {
    const angle = rng.next() * Math.PI * 2;
    const x = 40 + rng.next() * (arena.width - 80);
    const y = 40 + rng.next() * (arena.height - 80);
    spawnBullet(bullets, x, y, angle, 120 + rng.next() * 200, 4);
  }
  const stats = statsOf(world);
  const time = (work: () => void, rounds = 600): number => {
    const from = performance.now();
    for (let n = 0; n < rounds; n++) work();
    return ((performance.now() - from) / rounds) * 1000;
  };
  // Keep the room full: bullets that end are put back.
  const refill = (): void => {
    while (bullets.count < BULLETS) {
      spawnBullet(bullets, arena.width / 2, 100, rng.next() * Math.PI * 2, 200, 4);
    }
  };
  const move = time(() => {
    stepBullets(bullets, arena);
    refill();
  });
  const grid = time(() => buildBulletGrid(world.enemyGrid, bullets));
  const hits = time(() => findHit(world.enemyGrid, bullets, world.player, 4, world.found));
  // A mech in the middle of the room, as a dense pattern passes by.
  world.player.x = world.player.prevX = arena.width / 2;
  world.player.y = world.player.prevY = arena.height / 2;
  const sweep = time(() => stepGrazes(world, stats, true));
  // The worst case: every bullet within reach and about to count, as marks come back.
  for (let i = 0; i < bullets.count; i++) {
    const angle = rng.next() * Math.PI * 2;
    bullets.x[i] = bullets.prevX[i] = world.player.x + Math.cos(angle) * (20 + rng.next() * 30);
    bullets.y[i] = bullets.prevY[i] = world.player.y + Math.sin(angle) * (20 + rng.next() * 30);
  }
  buildBulletGrid(world.enemyGrid, bullets);
  const worst = time(() => {
    bullets.graze.fill(0);
    for (let i = 0; i < bullets.count; i++) bullets.graze[i] = world.tick + 1;
    stepGrazes(world, stats, true);
  });
  console.log(
    [
      `\n${BULLETS} bullets, microseconds a step:`,
      `  move them          ${move.toFixed(1)}`,
      `  build the grid     ${grid.toFixed(1)}`,
      `  find a hit         ${hits.toFixed(1)}`,
      `  the graze sweep    ${sweep.toFixed(1)}`,
      `  ...with all of them in reach and counting  ${worst.toFixed(1)}`,
    ].join('\n'),
  );
});

it('near misses the bot gets', () => {
  const content = loadBuiltInContent();
  const seeds = Number(process.env.RUNS ?? 10);
  const rows: string[] = [];
  for (const build of content.builds.keys()) {
    let grazes = 0;
    let minutes = 0;
    let fighting = 0;
    for (let seed = 1; seed <= seeds; seed++) {
      const { slots } = content.builds.get(build)!;
      const options = { seed, tuning: defaultTuning(), content, mode: 'run' } as const;
      const world = createWorld({ ...options, build: slots });
      const fights = playRun(world);
      grazes += world.tally.grazes;
      minutes += world.tick / (STEPS_PER_SECOND * 60);
      fighting += fights.reduce((sum, fight) => sum + fight.seconds, 0) / 60;
    }
    const heat = world(content).tuning.graze.heat;
    rows.push(
      `${build}: ${grazes} near misses in ${minutes.toFixed(1)} min, ${(grazes / fighting).toFixed(1)} a minute of fighting, ${((grazes / fighting) * heat).toFixed(0)} heat a minute`,
    );
  }
  console.log(`\n${rows.join('\n')}`);
});

const world = (content: ReturnType<typeof loadBuiltInContent>) =>
  createWorld({ seed: 1, tuning: defaultTuning(), content });
