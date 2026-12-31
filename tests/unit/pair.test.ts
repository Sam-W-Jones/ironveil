import { describe, expect, it } from 'vitest';
import { bossCard } from '../../src/game/hudNotes';
import { spawnBullet } from '../../src/sim/bullets';
import { attacksOf, healthOf, moveOf, type Enemy } from '../../src/sim/enemies';
import { hurtNear } from '../../src/sim/enemyHits';
import { hurtId, isChangingPlaces, isSecond, partnerOf, swapShare } from '../../src/sim/pair';
import { visit } from '../../src/sim/run';
import { bossOf, currentRoom } from '../../src/sim/runState';
import { takeSnapshot } from '../../src/sim/snapshot';
import { addEnemy } from '../../src/sim/spawning';
import { stepsIn } from '../../src/sim/time';
import { strikeArc } from '../../src/sim/sweep';
import { enemyContext, type World } from '../../src/sim/world';
import { distance, kill, openRoom, play, put } from './foes';
import { makeRun, press, startFight, wait } from './runWorlds';

/** Two bodies with one health (plan, Phase 10: the Twain). */

/** The Twain in an open room, awake. With `idle` they do nothing until told to. */
function twain(world: World, idle = false): [Enemy, Enemy] {
  expect(addEnemy(world.spawner, 'twain', world.enemies, enemyContext(world))).toBe(true);
  expect(world.enemies).toHaveLength(2);
  const [first, second] = world.enemies as [Enemy, Enemy];
  if (idle) for (const one of world.enemies) one.idle = -1e9;
  return [first, second];
}

/** One shot of yours at an enemy, from its left. */
function shoot(world: World, at: Enemy, damage: number, pierce = 0): void {
  spawnBullet(world.playerBullets, at.x - at.def.radius - 5, at.y, 0, 600, 4, {
    range: 900,
    pierce,
    damage,
  });
}

describe('a pair', () => {
  it('comes as two of one kind, apart from each other and from you, the second called in by the first', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const world = openRoom({ seed, you: { x: 300 + 20 * seed, y: 450 } });
      const [first, second] = twain(world);
      expect(second.def).toBe(first.def);
      expect([first.owner, second.owner]).toEqual([null, first.id]);
      expect(partnerOf(first, world.enemies)).toBe(second);
      expect(partnerOf(second, world.enemies)).toBe(first);
      expect([isSecond(first), isSecond(second)]).toEqual([false, true]);
      expect(distance(first, second)).toBeGreaterThan(2 * first.def.radius + 40);
      for (const one of world.enemies) {
        expect(distance(one, world.player)).toBeGreaterThan(world.tuning.enemies.bossNear - 1);
      }
    }
  });

  it('is not let in when there is room for only one of it', () => {
    const world = openRoom();
    for (let i = 0; i < 31; i++) put(world, 'husk', { x: 60 + 30 * i, y: 60 }, { idle: -1e9 });
    expect(addEnemy(world.spawner, 'twain', world.enemies, enemyContext(world))).toBe(false);
    expect(world.enemies).toHaveLength(31);
  });

  it('has one health: what hurts either hurts both, by the same', () => {
    const world = openRoom({ you: { x: 200, y: 800 } });
    const [first, second] = twain(world, true);
    shoot(world, second, 7);
    play(world, 2);
    expect([first.harm, second.harm]).toEqual([7, 7]);
    shoot(world, first, 5);
    play(world, 2);
    expect([first.harm, second.harm]).toEqual([12, 12]);
    // Only the one that was hit flashes.
    expect(first.sinceHit!).toBeLessThan(second.sinceHit!);
  });

  it('is hurt once by a shot that goes through both, a burst that reaches both and a cut across both', () => {
    const world = openRoom({ you: { x: 200, y: 800 } });
    const [first, second] = twain(world, true);
    Object.assign(first, { x: 500, y: 450 });
    Object.assign(second, { x: 580, y: 450 });
    first.def.move = { kind: 'stand' };
    first.def.pair!.move = { kind: 'stand' };
    shoot(world, first, 4, 5);
    play(world, 30);
    expect([first.harm, second.harm]).toEqual([4, 4]);
    expect(world.tally.enemyHits).toBe(1);

    expect(hurtNear(world.enemies, 540, 450, 100, 3)).toBe(1);
    expect(first.harm).toBe(7);

    const struck: number[] = [];
    const arc = { x: 540, y: 520, heading: 0, half: Math.PI, reach: 200 };
    const cut = (): number =>
      strikeArc(world.enemies, arc, 2, struck, world.arena, world.tuning.enemies);
    expect(cut()).toBe(1);
    expect(cut()).toBe(0);
    expect(first.harm).toBe(9);
    expect(hurtId(first)).toBe(hurtId(second));
  });

  it('begins each phase together, once, and never skips one', () => {
    const world = openRoom({ you: { x: 200, y: 800 } });
    const [first, second] = twain(world, true);
    const health = healthOf(first);
    for (const phase of [1, 2]) {
      shoot(world, phase === 1 ? first : second, 10 * health);
      play(world, 2);
      expect([first.phase, second.phase]).toEqual([phase, phase]);
      expect(first.harm).toBeCloseTo(health * (1 - first.def.phases[phase - 1]!.belowHealth), 9);
      expect(second.harm).toBe(first.harm);
      expect([first.pause > 0, second.pause > 0]).toEqual([true, true]);
      expect(world.tally.bossPhases).toBe(phase);
      play(world, 60);
    }
  });

  it('dies in one step, and counts as one kill', () => {
    const world = openRoom({ you: { x: 200, y: 800 } });
    const [, second] = twain(world, true);
    second.phase = 2;
    world.enemies[0]!.phase = 2;
    shoot(world, second, 1e6);
    play(world, 1);
    expect(world.enemies).toEqual([]);
    expect(world.tally.kills).toBe(1);
    expect(world.tally.killsOf).toEqual({ twain: 1 });
  });

  it('is never shielded by a Warden', () => {
    const world = openRoom({ you: { x: 200, y: 800 } });
    const [first, second] = twain(world, true);
    put(world, 'warden', { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 }, { idle: 0 });
    play(world, 10);
    expect([first.damageShare, second.damageShare]).toEqual([1, 1]);
  });
});

describe('a pair in a run', () => {
  /** A run in the Twain's own room, with the fight begun, from the first seed that has one. */
  function fight() {
    for (let seed = 1; ; seed++) {
      const { world, run } = makeRun(seed, false);
      visit(world, 2, 'boss');
      if (currentRoom(run).encounterId !== 'twain') continue;
      world.tuning.enemies.bossWarmupMs = 0;
      startFight(world);
      press(world);
      return { world, run };
    }
  }

  it('is one boss with one bar, one fall and its parts once, and no save is made meanwhile', () => {
    const { world, run } = fight();
    const [first, second] = world.enemies as [Enemy, Enemy];
    expect(bossOf(world)).toBe(first);
    expect(takeSnapshot(world)).toBeNull();
    // The shot that ends it meets the second.
    for (const one of world.enemies) one.phase = 2;
    first.harm = healthOf(first) - 1;
    second.harm = first.harm;
    shoot(world, second, 5);
    press(world);
    expect(run.fall).toMatchObject({ enemyId: 'twain', x: first.x, y: first.y, age: 0 });
    expect(world.tally.bossFalls).toBe(1);
    expect(run.stats.kills).toBe(1);
    expect(takeSnapshot(world)).toBeNull();
    wait(world, stepsIn(world.tuning.run.bossFallMs) + 5);
    expect(run.phase).toBe('cleared');
    expect(world.floor.items.length).toBeGreaterThan(0);
    expect(world.floor.items.length).toBeLessThanOrEqual(world.tuning.run.bossDrops);
    expect(world.tally.bossFalls).toBe(1);
  });

  it('has one card with its name as both wake together', () => {
    const { world } = fight();
    world.tuning.enemies.bossWarmupMs = 1800;
    for (const one of world.enemies) one.age = 0;
    expect(bossCard(world, world.tuning.words)).toMatchObject({ name: 'TWAIN', share: 0 });
    // Awake, it stays until its name has been up as long as the rule asks.
    for (const one of world.enemies) one.age = stepsIn(world.tuning.words.floorMs);
    expect(bossCard(world, world.tuning.words)).toBeNull();
  });

  it('is named by the last hit, whichever of them it was', () => {
    const { world, run } = fight();
    const [, second] = world.enemies as [Enemy, Enemy];
    for (const one of world.enemies) one.idle = -1e9;
    wait(world, 2);
    Object.assign(second, { x: world.player.x, y: world.player.y });
    press(world);
    expect(run.stats.lastHit).toMatchObject({ enemyId: 'twain' });
  });
});

describe('a pair changing places', () => {
  it('has one come close and the other keep off, and changes them every so often, after a sign', () => {
    const world = openRoom({ you: { x: 600, y: 450 } });
    const [first, second] = twain(world);
    const { swapMs, signMs } = first.def.pair!;
    const acts = (one: Enemy): unknown[] => [moveOf(one), attacksOf(one)];
    const near = [first.def.move, first.def.attacks];
    const far = [first.def.pair!.move, first.def.pair!.attacks];
    expect([acts(first), acts(second)]).toEqual([near, far]);
    let signed = 0;
    let last = 0;
    const times: number[] = [];
    let was = true;
    play(world, 1800, (n) => {
      const share = swapShare(first);
      expect(swapShare(second)).toBe(share);
      if (share !== null) {
        signed += 1;
        last = share;
        // Neither begins anything once it shows, so nothing is lost by it.
        expect([first.attack, second.attack]).toEqual([null, null]);
        expect(isChangingPlaces(first) && isChangingPlaces(second)).toBe(true);
      }
      if (first.pair!.firstNear === was) return;
      was = first.pair!.firstNear;
      times.push(n);
      expect(signed).toBe(Math.ceil(stepsIn(signMs)));
      expect(last).toBeGreaterThan(0.95);
      signed = 0;
      expect([acts(first), acts(second)]).toEqual(was ? [near, far] : [far, near]);
    });
    expect(times.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < times.length; i++) {
      const every = times[i]! - times[i - 1]!;
      expect(every).toBeGreaterThanOrEqual(stepsIn(swapMs + signMs) - 1);
      // Both finish what they are doing first, which takes a second or two.
      expect(every).toBeLessThan(stepsIn(swapMs + signMs + 2500));
    }
  });

  it('crosses in its second phase, each to where the other stood, and leaves one line of still bullets', () => {
    const world = openRoom({ you: { x: 600, y: 850 } });
    const [first, second] = twain(world, true);
    for (const one of [first, second]) {
      one.phase = 1;
      one.idle = -1e9;
    }
    Object.assign(first, { x: 300, y: 300 });
    Object.assign(second, { x: 900, y: 300 });
    for (const acts of first.def.phases) {
      acts.move = { kind: 'stand' };
      acts.pair!.move = { kind: 'stand' };
    }
    const { swapMs, signMs, cross } = first.def.phases[0]!.pair!;
    play(world, Math.ceil(stepsIn(swapMs)));
    // The sign is the two lanes.
    for (const [one, angle] of [
      [first, 0],
      [second, Math.PI],
    ] as const) {
      expect(one.warning).toMatchObject({ kind: 'lane' });
      expect(Math.cos(one.warning!.angle)).toBeCloseTo(Math.cos(angle), 9);
    }
    play(world, Math.ceil(stepsIn(signMs)) + 1);
    expect([first.charge !== null, second.charge !== null]).toEqual([true, true]);
    play(world, 70);
    expect([first.x, second.x]).toEqual([expect.closeTo(900, 6), expect.closeTo(300, 6)]);
    const { x, vx, count } = world.enemyBullets;
    const xs = Array.from(x.slice(0, count)).sort((a, b) => a - b);
    expect(Array.from(vx.slice(0, count)).every((v) => v === 0)).toBe(true);
    // One line and not two on top of each other.
    const { everyPx } = cross!.trail!;
    expect(count).toBeGreaterThan((0.8 * 600) / everyPx);
    expect(count).toBeLessThanOrEqual(600 / everyPx + 1);
    for (let i = 1; i < xs.length; i++) expect(xs[i]! - xs[i - 1]!).toBeGreaterThan(everyPx / 3);
    // They are near and far the other way about, and carry on.
    expect(first.pair).toMatchObject({ firstNear: false, sign: null });
    play(world, 60);
    expect(first.pair!.crossing).toBe(false);
    play(world, stepsIn(world.content.patterns.get('twain-line')!.lifeMs!));
    const lying = Array.from(world.enemyBullets.vx.slice(0, world.enemyBullets.count));
    expect(lying.filter((v) => v === 0)).toEqual([]);
  });

  it('begins its count again with a phase, whatever it was in the middle of', () => {
    const world = openRoom({ you: { x: 600, y: 850 } });
    const [first, second] = twain(world, true);
    first.pair!.age = 1e6;
    play(world, 5);
    expect(first.pair!.sign).not.toBeNull();
    first.phaseDue = true;
    second.phaseDue = true;
    play(world, 1);
    expect(first.pair).toMatchObject({ sign: null, crossing: false });
    expect([first.warning, second.warning]).toEqual([null, null]);
    kill(first);
    expect(first.phase).toBe(1);
  });
});
