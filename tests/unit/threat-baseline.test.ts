import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { createWorld, step, type World } from '../../src/sim/world';
import { RunBot } from './runBot';

/**
 * Level 0 is the game as it was before threat levels. These hashes were taken
 * from the simulation at the commit before the rules were made to work, so a
 * change that moves a draw or a number at level 0 shows here.
 */

/** A hash of what a step left behind: where everything is, and what has been drawn. */
function hashWorld(world: World, hash: number): number {
  const { player, enemies, enemyBullets, run, tally } = world;
  const parts: number[] = [
    player.x,
    player.y,
    enemies.length,
    enemyBullets.count,
    world.rng.next(),
  ];
  for (const enemy of enemies) parts.push(enemy.x, enemy.y, enemy.harm, enemy.idle, enemy.phase);
  for (let i = 0; i < enemyBullets.count; i += 7) parts.push(enemyBullets.x[i], enemyBullets.y[i]);
  parts.push(tally.kills, tally.enemyVolleys, run?.roomId ?? -1, run?.stats.damageTaken ?? 0);
  for (const part of parts) {
    // FNV-1a over the bits of each number, as text so that it needs no byte order.
    for (const char of String(part)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  }
  return hash;
}

function play(seed: number, straight: boolean, steps: number): number {
  const world = createWorld({
    seed,
    tuning: defaultTuning(),
    content: loadBuiltInContent(),
    mode: 'run',
  });
  const bot = new RunBot(world, straight);
  let hash = 2166136261;
  for (let i = 0; i < steps && !world.run!.ended; i++) {
    step(world, bot.input());
    if (i % 25 === 0) hash = hashWorld(world, hash);
  }
  return hash;
}

describe('level 0', () => {
  const cases: [number, boolean, number][] = [
    [11, false, 30000],
    [29, true, 30000],
    [57, false, 30000],
  ];
  it.each(cases)('plays seed %i step for step as it did before', (seed, straight, steps) => {
    expect(play(seed, straight, steps)).toBe(EXPECTED[`${seed}`]);
  });
});

const EXPECTED: Record<string, number> = { '11': 2672694050, '29': 1689195313, '57': 438247422 };
