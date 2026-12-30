import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { bossOf } from '../../src/sim/runState';
import { resumeRun, takeSnapshot } from '../../src/sim/snapshot';
import type { World } from '../../src/sim/world';
import { kill, put } from './foes';
import { goTo, makeRun, press, roomOf, startFight, wait } from './runWorlds';

/** A run is the same twice from one seed, with a boss's fall in it, and saved and loaded either side of it. */

/** Everything about a world that a later step could depend on. */
function state(world: World): string {
  const { loot, ...run } = world.run!;
  return JSON.stringify({
    tick: world.tick,
    rng: world.rng.state,
    phantoms: world.phantomRng.state,
    loot: loot.state,
    run,
    player: world.player,
    floor: world.floor,
    tally: world.tally,
    enemies: world.enemies.map(({ x, y, harm, id }) => [id, x, y, harm]),
    bullets: world.enemyBullets.count,
  });
}

/** In the boss room with the fight begun: the save point before the fall. */
function atBossRoom(seed: number): World {
  const { world, run } = makeRun(seed, false);
  goTo(world, roomOf(run, 'boss')!);
  return world;
}

/** Fights, kills the boss part way in, and waits out the fall and some after. */
function fightAndFall(world: World): void {
  startFight(world);
  wait(world, 150);
  const boss = bossOf(world)!;
  kill(boss);
  wait(world, 400);
}

const resume = (world: World): World => {
  const saved = takeSnapshot(world)!;
  return resumeRun({ tuning: defaultTuning(), content: loadBuiltInContent() }, saved);
};

describe('a run with a boss falling in it', () => {
  it('is the same twice from one seed', () => {
    const one = atBossRoom(11);
    const two = atBossRoom(11);
    fightAndFall(one);
    fightAndFall(two);
    expect(one.run!.phase).toBe('cleared');
    expect(state(one)).toBe(state(two));
  });

  it('is the same when saved on entering the room and loaded', () => {
    const straight = atBossRoom(12);
    const saved = atBossRoom(12);
    const loaded = resume(saved);
    fightAndFall(straight);
    fightAndFall(loaded);
    expect(state(loaded)).toBe(state(straight));
  });

  it('is the same when saved after the fall and loaded, and then played on', () => {
    const straight = atBossRoom(13);
    const saved = atBossRoom(13);
    fightAndFall(straight);
    fightAndFall(saved);
    const loaded = resume(saved);
    press(straight);
    press(loaded);
    wait(straight, 200);
    wait(loaded, 200);
    expect(state(loaded)).toBe(state(straight));
  });

  it('cannot be saved while the boss falls', () => {
    const world = atBossRoom(14);
    startFight(world);
    wait(world, 60);
    kill(bossOf(world)!);
    press(world);
    expect(world.run!.fall).not.toBeNull();
    expect(takeSnapshot(world)).toBeNull();
  });
});

describe('more than one boss', () => {
  /** Puts a second boss in the room, awake and apart from the first. */
  function twoBosses(seed: number) {
    const world = atBossRoom(seed);
    world.tuning.enemies.bossWarmupMs = 0;
    startFight(world);
    wait(world, 5);
    const first = bossOf(world)!;
    const second = put(world, 'gatekeeper', { x: first.x, y: first.y + 200 });
    return { world, first, second };
  }

  it('leaves the parts of each when both fall in one step', () => {
    const { world, first, second } = twoBosses(21);
    kill(first);
    kill(second);
    press(world);
    wait(world, 200);
    expect(world.run!.phase).toBe('cleared');
    expect(world.floor.items).toHaveLength(2 * world.tuning.run.bossDrops);
  });

  it('leaves the parts of the first when the second falls during its fall', () => {
    const { world, first, second } = twoBosses(22);
    kill(first);
    press(world);
    wait(world, 20);
    kill(second);
    press(world);
    expect(world.floor.items).toHaveLength(world.tuning.run.bossDrops);
    wait(world, 200);
    expect(world.run!.phase).toBe('cleared');
    expect(world.floor.items).toHaveLength(2 * world.tuning.run.bossDrops);
  });
});

describe('what a boss calls in', () => {
  it('falls with it, and counts for nothing, and its fire is gone with it', () => {
    const world = atBossRoom(30);
    world.tuning.enemies.bossWarmupMs = 0;
    startFight(world);
    world.enemies.length = 0;
    // The Loom calls in gnats once it is below two thirds of its health.
    const boss = put(world, 'loom', { x: world.player.x + 250, y: world.player.y }, { idle: 0 });
    boss.harm = boss.def.health * 0.4;
    boss.phaseDue = true;
    for (let n = 0; n < 1200 && world.enemies.length < 3; n++) press(world);
    expect(world.enemies.length).toBeGreaterThan(1);
    expect(world.enemies.some((e) => e.owner === boss.id)).toBe(true);
    const kills = world.tally.kills;
    kill(boss);
    press(world);
    expect(world.enemies).toHaveLength(0);
    expect(world.tally.kills).toBe(kills + 1);
    expect(world.enemyBullets.count).toBe(0);
    expect(world.shells.filter((s) => s.side === 'enemy')).toHaveLength(0);
    wait(world, 200);
    expect(world.run!.phase).toBe('cleared');
    expect(world.floor.items).toHaveLength(world.tuning.run.bossDrops);
  });
});
