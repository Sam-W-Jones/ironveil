import { describe, expect, it } from 'vitest';
import { makerOf, setMaker, spawnBullet } from '../../src/sim/bullets';
import { stepBullets } from '../../src/sim/bullets';
import { launchShell } from '../../src/sim/shells';
import { NO_INPUT } from '../../src/sim/player';
import { createWorld, step, type World } from '../../src/sim/world';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { kill, put, play } from './foes';
import { makeRun, press } from './runWorlds';

/** What last hit you, for the summary (plan, Phase 7). */

function ready(seed = 1): World {
  const { world } = makeRun(seed, false);
  // No enemy appears or acts unless a test puts it there.
  world.tuning.enemies.warmupMs = 0;
  return world;
}

describe('what last hit you', () => {
  it('is nothing before anything has', () => {
    expect(ready().run!.stats.lastHit).toBeNull();
  });

  it('is the type that fired a bullet, even once it is gone', () => {
    const world = ready();
    const { player, enemyBullets } = world;
    setMaker(enemyBullets, 'loom');
    spawnBullet(enemyBullets, player.x, player.y, 0, 10, 8);
    setMaker(enemyBullets, null);
    press(world);
    expect(enemyBullets.count).toBe(0);
    expect(world.run!.stats.lastHit).toEqual({ kind: 'bullet', enemyId: 'loom' });
  });

  it('is nobody for a bullet nobody fired, as stress mode makes', () => {
    const world = ready();
    const { player, enemyBullets } = world;
    spawnBullet(enemyBullets, player.x, player.y, 0, 10, 8);
    expect(makerOf(enemyBullets, 0)).toBeNull();
    press(world);
    expect(world.run!.stats.lastHit).toEqual({ kind: 'bullet', enemyId: null });
  });

  it('keeps whose a bullet is when others are removed round it', () => {
    const world = ready();
    // Where the mech stands there is no cover, whatever the room.
    const { enemyBullets: store, player } = world;
    for (const id of ['a', 'b', 'c']) {
      setMaker(store, id);
      spawnBullet(store, player.x, player.y, 0, 10, 4);
    }
    setMaker(store, null);
    spawnBullet(store, player.x, player.y, 0, 10, 4);
    expect([0, 1, 2, 3].map((i) => makerOf(store, i))).toEqual(['a', 'b', 'c', null]);
    // Remove the first: the last moves into its place with its maker.
    store.life[0] = 0;
    stepBullets(store, world.arena);
    expect([0, 1, 2].map((i) => makerOf(store, i))).toEqual([null, 'b', 'c']);
  });

  it('is the type of a shell that landed on you', () => {
    const world = ready();
    const { player } = world;
    // Without its burst, whose bullets would hit first.
    const pattern = { ...world.content.patterns.get('mortar-shell')!, burst: undefined };
    launchShell(
      { shells: world.shells, side: 'enemy', maker: 'siege' },
      pattern,
      { x: player.x - 100, y: player.y },
      player,
      world.arena,
    );
    for (let n = 0; n < 200 && world.tally.playerHits === 0; n++) press(world);
    expect(world.tally.playerHits).toBe(1);
    expect(world.run!.stats.lastHit).toEqual({ kind: 'shell', enemyId: 'siege' });
  });

  it('is the type of a body that touched you', () => {
    const world = ready();
    const { player } = world;
    put(world, 'husk', { x: player.x + 5, y: player.y });
    play(world, 2);
    expect(world.run!.stats.lastHit).toEqual({ kind: 'body', enemyId: 'husk' });
  });

  it('is heat, with nobody, when a core burns', () => {
    const world = ready();
    world.player.weapon.heat.burns = true;
    press(world);
    expect(world.run!.stats.lastHit).toEqual({ kind: 'heat', enemyId: null });
  });

  it('is not set by a hit an aegis takes', () => {
    const world = ready();
    const { player, enemyBullets } = world;
    player.build.back = 'aegis-projector';
    press(world, { ability: true });
    expect(player.backs.back.aegis.up).toBe(0);
    setMaker(enemyBullets, 'loom');
    spawnBullet(enemyBullets, player.x, player.y, 0, 10, 8);
    setMaker(enemyBullets, null);
    press(world);
    expect(world.tally.aegisBroken).toBe(1);
    expect(world.run!.stats.lastHit).toBeNull();
  });

  it('is the latest of several', () => {
    const world = ready();
    world.player.weapon.heat.burns = true;
    press(world);
    const { player, enemyBullets } = world;
    // Wait out the grace a hit leaves.
    play(world, 300);
    setMaker(enemyBullets, 'loom');
    spawnBullet(enemyBullets, player.x, player.y, 0, 10, 8);
    setMaker(enemyBullets, null);
    press(world);
    expect(world.run!.stats.lastHit).toEqual({ kind: 'bullet', enemyId: 'loom' });
  });

  it("belongs to the volatile elite for what it leaves, and to whoever's bullet burst", () => {
    const world = ready();
    const { player, enemyBullets } = world;
    const flare = put(world, 'husk', { x: player.x + 300, y: player.y }, { trait: 'volatile' });
    kill(flare);
    press(world);
    expect(enemyBullets.count).toBeGreaterThan(0);
    for (let i = 0; i < enemyBullets.count; i++) expect(makerOf(enemyBullets, i)).toBe('husk');
    // A bullet that bursts where it ends hands its maker on.
    const other = ready();
    const store = other.enemyBullets;
    setMaker(store, 'loom');
    spawnBullet(store, 200, 200, 0, 10, 4, { damage: 1, range: 0, pierce: 0, burst: 'husk-ring' });
    setMaker(store, null);
    play(other, 2);
    expect(store.count).toBeGreaterThan(0);
    for (let i = 0; i < store.count; i++) expect(makerOf(store, i)).toBe('loom');
  });

  it('is a world without a run all the same: nothing to keep, nothing to break', () => {
    const world = createWorld({ seed: 1, tuning: defaultTuning(), content: loadBuiltInContent() });
    spawnBullet(world.enemyBullets, world.player.x, world.player.y, 0, 10, 8);
    expect(() => step(world, NO_INPUT)).not.toThrow();
  });
});
