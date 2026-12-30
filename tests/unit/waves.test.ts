import { describe, expect, it } from 'vitest';
import type { EncounterDef, WaveDef } from '../../src/data/schemas';
import { loadBuiltInContent } from '../../src/data/content';
import { kindsOf } from '../../src/data/schemas';
import { isActive } from '../../src/sim/enemies';
import { MAX_KINDS } from '../../src/sim/limits';
import { Rng } from '../../src/sim/rng';
import { createWaves, drawFight, startWaves, stepWaves } from '../../src/sim/waves';
import { enemyContext } from '../../src/sim/world';
import { makeWorld } from './worlds';

const husks = (count: number, next: Partial<WaveDef> = {}): WaveDef => ({
  enemies: [{ enemyId: 'husk', count }],
  ...next,
});

/** A quiet room, and a fight of these waves in it, stepped on its own. */
function fight(...waves: WaveDef[]) {
  const world = makeWorld(3, 0);
  const { enemies, spawner } = world;
  const context = enemyContext(world);
  const state = createWaves();
  const encounter: EncounterDef = {
    id: 'test',
    kinds: ['fight'],
    sectors: ['here'],
    grade: 1,
    waves,
  };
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

describe('a drawn fight', () => {
  const encounter: EncounterDef = {
    id: 'test',
    kinds: ['fight'],
    sectors: ['here'],
    grade: 1,
    waves: [
      { enemies: [{ enemyId: 'husk', or: ['gnat'], count: 2, upTo: 4 }], nextWhenLeft: 1 },
      { enemies: [{ enemyId: 'ram', count: 1 }] },
    ],
  };
  const drawn = (seed: number, longer = false) => drawFight(encounter, new Rng(seed), longer);

  it('is the same again from the same generator', () => {
    for (let seed = 0; seed < 20; seed++) expect(drawn(seed)).toEqual(drawn(seed));
  });

  it('makes every choice the data leaves open, and no other', () => {
    const firsts = Array.from({ length: 60 }, (_, seed) => drawn(seed).waves[0].enemies[0]);
    expect(new Set(firsts.map(({ enemyId }) => enemyId))).toEqual(new Set(['husk', 'gnat']));
    expect(new Set(firsts.map(({ count }) => count))).toEqual(new Set([2, 3, 4]));
    expect(drawn(1).waves[1].enemies).toEqual([{ enemyId: 'ram', count: 1 }]);
  });

  it('has its last wave twice when it is longer', () => {
    const { waves } = drawn(1, true);
    expect(waves).toHaveLength(3);
    // One enemy has to die before the wave after it, or both would come at once.
    expect(waves[1].nextWhenLeft).toBe(0);
    expect(waves[2]).toEqual({ enemies: [{ enemyId: 'ram', count: 1 }] });
  });

  it('never has its last wave twice with more kinds than a room may hold', () => {
    const open: EncounterDef = {
      ...encounter,
      waves: [
        {
          enemies: [
            { enemyId: 'husk', or: ['gnat'], count: 1 },
            { enemyId: 'ram', or: ['sentry'], count: 1 },
            { enemyId: 'lancer', or: ['mortar'], count: 2 },
          ],
        },
      ],
    };
    const separate = new Set<number>();
    for (let seed = 0; seed < 60; seed++) {
      const { waves } = drawFight(open, new Rng(seed), true);
      const kinds = new Set(waves.flatMap(({ enemies }) => enemies.map(({ enemyId }) => enemyId)));
      // Either they may stand together within the limit, or the second waits for the first.
      if (kinds.size > MAX_KINDS) expect(waves[0].nextWhenLeft).toBe(0);
      else separate.add(waves[0].nextWhenLeft ?? 0);
    }
    expect(separate).toEqual(new Set([1]));
  });
});

describe('the shipped fights, drawn', () => {
  const content = loadBuiltInContent();

  it('stay within their counts and their kinds, and never show a wave more than three kinds', () => {
    for (const fight of content.encounters.values()) {
      for (let seed = 0; seed < 40; seed++) {
        const drawn = drawFight(fight, new Rng(seed), seed % 2 === 0);
        // A cache has its last wave twice.
        expect(drawn.waves.length).toBe(fight.waves.length + (seed % 2 === 0 ? 1 : 0));
        for (const [w, wave] of drawn.waves.entries()) {
          const own = fight.waves[Math.min(w, fight.waves.length - 1)];
          for (const [n, { enemyId, count }] of wave.enemies.entries()) {
            expect(kindsOf(own.enemies[n]), fight.id).toContain(enemyId);
            expect(count, fight.id).toBeGreaterThanOrEqual(own.enemies[n].count);
            expect(count, fight.id).toBeLessThanOrEqual(
              own.enemies[n].upTo ?? own.enemies[n].count,
            );
          }
          const last = drawn.waves[w - 1];
          const mayStay = w > 0 && ((last.nextWhenLeft ?? 0) > 0 || last.nextAfterMs !== undefined);
          const before = mayStay ? last : null;
          const kinds = new Set(
            [...(before?.enemies ?? []), ...wave.enemies].map(({ enemyId }) => enemyId),
          );
          expect(kinds.size, `${fight.id} wave ${w + 1}`).toBeLessThanOrEqual(MAX_KINDS);
        }
      }
    }
  });
});
