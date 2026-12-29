import { describe, expect, it } from 'vitest';
import type { EncounterDef, WaveDef } from '../../src/data/schemas';
import { isActive, type EnemyContext } from '../../src/sim/enemies';
import { createWaves, startWaves, stepWaves } from '../../src/sim/waves';
import { makeWorld } from './worlds';

const husks = (count: number, next: Partial<WaveDef> = {}): WaveDef => ({
  enemies: [{ enemyId: 'husk', count }],
  ...next,
});

/** A quiet room, and a fight of these waves in it, stepped on its own. */
function fight(...waves: WaveDef[]) {
  const world = makeWorld(3, 0);
  const { arena, content, rng, tuning, player, enemies, spawner } = world;
  const context: EnemyContext = { arena, content, rng, settings: tuning.enemies, target: player };
  const state = createWaves();
  const encounter: EncounterDef = { id: 'test', kinds: ['fight'], sectors: ['here'], waves };
  startWaves(state, encounter);
  const step = (): boolean => stepWaves(state, spawner, enemies, context);
  const run = (steps: number): void => {
    for (let i = 0; i < steps; i++) expect(step()).toBe(false);
  };
  /** Takes this many of the oldest enemies out, as if they had died. */
  const kill = (count: number): void => void enemies.splice(0, count);
  return { world, enemies, state, step, run, kill };
}

describe('waves', () => {
  it('bring the first in at once, all together, warming up and away from you', () => {
    const { world, enemies, state, step } = fight(husks(4));
    expect(step()).toBe(false);
    expect(enemies).toHaveLength(4);
    expect(state.sent).toBe(1);
    for (const enemy of enemies) {
      expect(enemy.age).toBe(0);
      expect(isActive(enemy, world.tuning.enemies)).toBe(false);
      const away = Math.hypot(enemy.x - world.player.x, enemy.y - world.player.y);
      expect(away).toBeGreaterThanOrEqual(world.tuning.enemies.spawnDistance);
    }
  });

  it('wait for the last enemy when a wave says nothing', () => {
    const { enemies, run, kill, step } = fight(husks(2), husks(3));
    run(500);
    kill(1);
    run(500);
    expect(enemies).toHaveLength(1);
    kill(1);
    expect(step()).toBe(false);
    expect(enemies).toHaveLength(3);
  });

  it('come once nextWhenLeft are left', () => {
    const { enemies, run, kill } = fight(husks(4, { nextWhenLeft: 2 }), husks(3));
    run(100);
    kill(1);
    run(100);
    expect(enemies).toHaveLength(3);
    kill(1);
    run(1);
    expect(enemies).toHaveLength(5);
  });

  it('come after nextAfterMs, however many are left', () => {
    const { enemies, run } = fight(husks(2, { nextAfterMs: 1000 }), husks(3));
    // The first came in step 1, and the next comes 60 steps later.
    run(60);
    expect(enemies).toHaveLength(2);
    run(1);
    expect(enemies).toHaveLength(5);
  });

  it('are won when the last enemy of the last wave is gone, and not before', () => {
    const { run, kill, step } = fight(husks(1), husks(1));
    run(10);
    kill(1);
    run(10);
    kill(1);
    expect(step()).toBe(true);
  });

  it('keep an enemy waiting until there is room for it', () => {
    const { world, enemies, state, run, kill, step } = fight(husks(2));
    // A room its walls almost fill: nothing fits.
    const { arena } = world;
    const { floor } = arena;
    const small = { ...floor };
    Object.assign(floor, { w: 10, h: 10 });
    run(5);
    expect(enemies).toHaveLength(0);
    expect(state.waiting).toHaveLength(2);
    Object.assign(floor, small);
    run(1);
    expect(enemies).toHaveLength(2);
    kill(2);
    expect(step()).toBe(true);
  });

  it('do nothing without a fight', () => {
    const { enemies, state, step } = fight(husks(2));
    startWaves(state, null);
    expect(step()).toBe(false);
    expect(enemies).toEqual([]);
  });
});
