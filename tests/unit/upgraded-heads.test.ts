import { describe, expect, it } from 'vitest';
import type { Build } from '../../src/sim/build';
import type { Enemy } from '../../src/sim/enemy';
import { resumeRun, takeSnapshot, type RunSnapshot } from '../../src/sim/snapshot';
import { isLocked } from '../../src/sim/doors';
import { stepsIn } from '../../src/sim/time';
import { step, type World } from '../../src/sim/world';
import { NO_INPUT } from '../../src/sim/player';
import { dropPart } from '../../src/sim/salvage';
import { goTo, makeRun, press, wait, waive } from './runWorlds';
import { addTarget, fitted, hold, rest, right } from './shootingRange';
import { strangeRoom } from './strangeFit';
import { openOn } from './worksRoom';

/** What the upgrades in src/data/upgrades/heads.json do to the older heads, each as its line says. */

function range(parts: Partial<Build>): World {
  const world = fitted({ rightArm: null, back: null, leftArm: 'autocannon', ...parts });
  world.arena = { ...world.arena, cover: [] };
  return world;
}

/** The same run, saved and taken up again. */
function resumed({ content, tuning }: World, saved: RunSnapshot | null): World {
  return resumeRun({ content, tuning }, saved!);
}

/** Has an enemy's next shot this many steps away. */
function firesIn(enemy: Enemy, steps: number): Enemy {
  const [attack] = enemy.def.attacks;
  Object.assign(enemy, { def: { ...enemy.def, attacks: [{ ...attack, cooldownMs: 3000 }] } });
  enemy.idle = stepsIn(3000) - steps;
  return enemy;
}

describe('the scanner’s weak spot', () => {
  it('doubles the damage an enemy takes while its next shot shows, and only then', () => {
    const harm = (head: string, steps: number): number => {
      const world = range({ head });
      const enemy = firesIn(addTarget(world, 60, 5000), steps);
      for (let i = 0; i < 24; i++) {
        // It stays as far from its shot as it was.
        enemy.idle = stepsIn(3000) - steps;
        hold(world, 1);
      }
      return enemy.harm;
    };
    expect(harm('scanner^weakspot', 20)).toBe(harm('scanner', 20) * 2);
    expect(harm('scanner^weakspot', 170)).toBe(harm('scanner', 170));
  });
});

describe('the scanner’s jammer', () => {
  it('stops a volley that shows, once the enemy is hurt enough', () => {
    const volleys = (head: string, health: number): number => {
      const world = range({ head });
      const enemy = firesIn(addTarget(world, 60, health), 50);
      for (let i = 0; i < 70; i++) hold(world, 1);
      expect(enemy.harm).toBeGreaterThan(0);
      expect(enemy.harm).toBeLessThan(health);
      return world.tally.enemyVolleys;
    };
    expect(volleys('scanner', 24)).toBeGreaterThan(0);
    expect(volleys('scanner^jammer', 24)).toBe(0);
    // Too little of its health is gone.
    expect(volleys('scanner^jammer', 5000)).toBeGreaterThan(0);
  });
});

describe('the tracker’s fixation', () => {
  it('turns every bullet to the enemy under your aim, past nearer ones', () => {
    const world = range({ head: 'tracker^fixation' });
    const near = addTarget(world, 90, 5000, -70);
    const aimed = addTarget(world, 330, 5000, -90);
    const aimAt = { x: aimed.x, y: aimed.y };
    for (let i = 0; i < 120; i++) step(world, { ...right(world, true), aimAt });
    expect(aimed.harm).toBeGreaterThan(0);
    expect(near.harm).toBe(0);
  });

  it('has a bullet that goes round it without a hit end all the same', () => {
    const world = strangeRoom({ head: 'tracker^fixation', leftArm: 'autocannon' });
    Object.assign(world.player, { x: 600, prevX: 600 });
    const target = addTarget(world, 120, 1e6);
    // Fired wide of it, they turn to it too late to meet it.
    const aimAt = { x: 600, y: 750 };
    for (let i = 0; i < 1200; i++) {
      world.player.weapon.heat.value = 0;
      step(world, { ...NO_INPUT, fire: true, aimAt });
    }
    expect(target.harm).toBe(0);
    expect(world.playerBullets.count).toBeGreaterThan(0);
    rest(world, stepsIn(world.tuning.strange.guideMs));
    expect(world.playerBullets.count).toBe(0);
  });
});

describe('the tracker’s return path', () => {
  it('turns a bullet that has hit nothing round, once', () => {
    const behindHit = (head: string): number => {
      const world = range({ head });
      const behind = addTarget(world, -120, 5000);
      hold(world, 1);
      rest(world, 260);
      return behind.harm;
    };
    expect(behindHit('tracker')).toBe(0);
    expect(behindHit('tracker^returnpath')).toBeGreaterThan(0);
  });
});

describe('the prospector’s grave goods', () => {
  /** Kills this many enemies beside the mech, in a room of a run. */
  const killing = (count: number): World => {
    const world = makeRun(5).world;
    world.player.build.head = 'prospector^gravegoods';
    for (let i = 0; i < count; i++) {
      addTarget(world, 130, 1).harm = 5;
      wait(world, 1);
    }
    return world;
  };

  it('leaves scrap where every tenth kill fell, for you to walk over', () => {
    expect(killing(9).floor.heaps).toHaveLength(0);
    const world = killing(10);
    expect(world.floor.heaps).toHaveLength(1);
    const { scrap } = world.run!;
    const [heap] = world.floor.heaps;
    expect(heap.x).toBeCloseTo(world.player.x + 130, 0);
    Object.assign(world.player, { x: heap.x, y: heap.y });
    wait(world, 1);
    expect(world.floor.heaps).toHaveLength(0);
    expect(world.run!.scrap).toBe(scrap + heap.scrap);
  });

  it('is there again when you come back to the room, with the parts that lie there', () => {
    const world = killing(10);
    const { heaps, items } = world.floor;
    dropPart(world.floor, 'pulse', { x: 300, y: 300 }, false, world.tuning.salvage);
    const [heap] = heaps;
    const home = world.run!.roomId;
    const next = world.run!.map.rooms.find(({ id }) => id !== home)!.id;
    goTo(world, next);
    expect([heaps.length, items.length]).toEqual([0, 0]);
    goTo(world, home);
    expect(heaps).toEqual([heap]);
    expect(items).toHaveLength(1);
  });

  it('is there again when the run is taken up', () => {
    const world = killing(14);
    rest(world, 60);
    const again = resumed(world, takeSnapshot(world));
    expect(again.floor.heaps).toEqual(world.floor.heaps);
    expect(again.player.gear.graves).toBe(4);
  });
});

describe('the prospector’s assay', () => {
  it('pays double for the first part you strip in each room, whenever you come back to it', () => {
    const { world, run } = makeRun(5);
    world.player.build.head = 'prospector^assay';
    const strip = (): number => {
      const before = world.run!.scrap;
      openOn(world, 'pulse');
      press(world, { strip: true });
      press(world, { strip: true });
      press(world, { leave: true });
      wait(world, 60);
      return world.run!.scrap - before;
    };
    const { military } = world.tuning.scrap;
    expect(strip()).toBe(military * 2);
    expect(strip()).toBe(military);
    // It is the room that has paid, and a run taken up knows which.
    const first = run.roomId;
    expect(resumed(world, takeSnapshot(world)).run!.rooms[first]!.assayed).toBe(true);
    const next = run.map.rooms.find(({ id }) => id !== first)!.id;
    goTo(world, next);
    if (isLocked(run)) waive(world);
    expect(strip()).toBe(military * 2);
    expect(strip()).toBe(military);
    goTo(world, first);
    expect(strip()).toBe(military);
  });
});

describe('the coolant head’s flash freeze', () => {
  it('stops the enemies near a kill, but never a boss', () => {
    const world = range({ head: 'coolant-head^flashfreeze' });
    addTarget(world, 60, 1);
    const near = addTarget(world, 130, 500, 60);
    const far = addTarget(world, 420, 500, -200);
    const boss = addTarget(world, 130, 500, -60);
    Object.assign(boss, { def: { ...boss.def, rank: 'boss' } });
    for (let i = 0; i < 40 && world.tally.kills === 0; i++) hold(world, 1);
    expect(near.frozen).toBeGreaterThan(30);
    expect([far.frozen, boss.frozen]).toEqual([0, 0]);
    const { idle } = near;
    rest(world, 10);
    expect(near.idle).toBe(idle);
    rest(world, 90);
    expect(near.idle).toBeGreaterThan(idle);
  });
});

describe('the coolant head’s cold blood', () => {
  it('has firing add no heat for two seconds after a kill', () => {
    const world = range({ head: 'coolant-head^coldblood' });
    addTarget(world, 60, 1);
    for (let i = 0; i < 40 && world.tally.kills === 0; i++) hold(world, 1);
    const { heat } = world.player.weapon;
    heat.value = 30;
    hold(world, 110);
    expect(heat.value).toBeLessThanOrEqual(30);
    hold(world, 60);
    expect(heat.value).toBeGreaterThan(30);
  });
});
