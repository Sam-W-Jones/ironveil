import { describe, expect, it } from 'vitest';
import { PLAIN_BULLET, spawnBullet } from '../../src/sim/bullets';
import { doorZones } from '../../src/sim/doors';
import { createEnemy, healthOf } from '../../src/sim/enemies';
import { OPPOSITE, OUTWARD, SIDES } from '../../src/sim/map';
import { NO_INPUT } from '../../src/sim/player';
import { currentRoom, currentSector, waveOf } from '../../src/sim/runState';
import { dropPart } from '../../src/sim/salvage';
import { stepsIn } from '../../src/sim/time';
import { step } from '../../src/sim/world';
import {
  doorSides,
  goTo,
  leaveBy,
  makeRun,
  place,
  press,
  roomOf,
  setLoot,
  standInDoor,
  startFight,
  wait,
  win,
} from './runWorlds';
import { makeWorld } from './worlds';

/** A run standing in the first fight room, just after arriving. */
function atFight(seed = 1) {
  const { world, run } = makeRun(seed);
  goTo(world, roomOf(run, 'fight')!);
  return { world, run };
}

describe('a run', () => {
  it('begins at the start of the first sector, where nothing happens', () => {
    const { world, run } = makeRun(4);
    expect(run).toMatchObject({ seed: 4, sector: 0, roomId: 0, phase: 'quiet', ended: null });
    expect(currentRoom(run).kind).toBe('start');
    expect(currentSector(world, run).id).toBe('upper-yards');
    expect(world.room).toBe(world.content.rooms.get(currentRoom(run).templateId));
    expect(place(world)).toEqual(world.room.playerStart);
    wait(world, 600);
    expect(world.enemies).toEqual([]);
    expect(run).toMatchObject({ phase: 'quiet', roomId: 0 });
    expect(run.stats.steps).toBe(600);
  });

  it('is nothing to the sandbox', () => {
    const world = makeWorld(1);
    expect(world.run).toBeNull();
    expect(world.room).toBe(world.content.room);
    expect(doorZones(world)).toEqual([]);
  });

  it('knows its doors: one for each neighbour, against the middle of its wall', () => {
    const { world, run } = makeRun(2);
    const zones = doorZones(world);
    expect(zones.length).toBeGreaterThan(0);
    const { floor } = world.arena;
    for (const { side, rect, to, locked, cameBy } of zones) {
      expect(to).toBe(currentRoom(run).doors[side]);
      expect([locked, cameBy]).toEqual([false, false]);
      const across = side === 'north' || side === 'south';
      const middle = across ? rect.x + rect.w / 2 : rect.y + rect.h / 2;
      expect(middle).toBe(across ? floor.x + floor.w / 2 : floor.y + floor.h / 2);
      expect(across ? rect.w : rect.h).toBe(world.tuning.run.doorWidth);
    }
  });
});

describe('a fight', () => {
  it('starts a moment after you arrive, and locks the doors until it is won', () => {
    const { world, run } = atFight();
    expect(run.phase).toBe('arriving');
    expect(waveOf(run)).toBeNull();
    // 700 ms is 42 steps, and the first was the one that ended the dark.
    for (let i = 0; i < 600 && run.phaseAge < 41; i++) press(world);
    expect(run.phase).toBe('arriving');
    expect(doorZones(world).every(({ locked }) => !locked)).toBe(true);
    wait(world, 1);
    expect(run.phase).toBe('fighting');
    expect(world.enemies.length).toBeGreaterThan(0);
    expect(waveOf(run)).toEqual({ wave: 1, of: run.waves.encounter!.waves.length });
    expect(doorZones(world).every(({ locked }) => locked)).toBe(true);
    const there = run.roomId;
    for (const side of doorSides(world)) {
      standInDoor(world, side);
      wait(world, 3);
    }
    expect(run).toMatchObject({ roomId: there, transition: null });

    win(world);
    expect(run).toMatchObject({ phase: 'cleared', dryClears: 1 });
    expect(run.rooms[there]!.cleared).toBe(true);
    expect(run.stats.roomsCleared).toBe(1);
    expect(world.tally.roomsCleared).toBe(1);
    expect(run.stats.kills).toBe(world.tally.kills);
    expect(doorZones(world).every(({ locked }) => !locked)).toBe(true);
  });

  it('can be left before it starts, and waits for you', () => {
    const { world, run } = makeRun(1);
    const side = SIDES.find((s) => currentRoom(run).doors[s] === roomOf(run, 'fight'))!;
    leaveBy(world, side);
    leaveBy(world, OPPOSITE[side]);
    expect(run.roomId).toBe(0);
    leaveBy(world, side);
    expect(run.phase).toBe('arriving');
    startFight(world);
    expect(run.phase).toBe('fighting');
  });

  it('makes every bullet of both sides vanish when it is won', () => {
    const { world, run } = atFight();
    startFight(world);
    while (run.phase === 'fighting') {
      for (const enemy of world.enemies) enemy.harm = healthOf(enemy);
      const { x, y } = world.player;
      spawnBullet(world.enemyBullets, x, y, 0, 60, 5, PLAIN_BULLET);
      press(world, { fire: true, aimAt: { x: 0, y: 0 } });
      if (run.phase === 'fighting') expect(world.enemyBullets.count).toBeGreaterThan(0);
    }
    expect(world.enemyBullets.count).toBe(0);
    expect(world.playerBullets.count).toBe(0);
  });

  it('does not come back once it is won', () => {
    const { world, run } = atFight();
    win(world);
    const there = run.roomId;
    leaveBy(world, doorSides(world)[0]!);
    goTo(world, there);
    expect(run.phase).toBe('cleared');
    wait(world, 300);
    expect(world.enemies).toEqual([]);
    expect(run.stats.roomsCleared).toBe(1);
  });

  it('mends pips when it is won, never past the full count, and no part', () => {
    const lostAfter = (lost: number, clearPips = 1) => {
      const { world } = atFight();
      world.tuning.run.clearPips = clearPips;
      startFight(world);
      world.player.armour.lost = lost;
      world.player.armour.offline.legs = true;
      win(world);
      expect(world.player.armour.offline.legs).toBe(true);
      return world.player.armour.lost;
    };
    expect(lostAfter(2)).toBe(1);
    expect(lostAfter(0)).toBe(0);
    expect(lostAfter(2, 6)).toBe(0);
    // One more lost than there are pips, as after a hard hit: a pip is still a pip.
    expect(lostAfter(4)).toBe(2);
  });

  it('holds a door you are standing in when it opens, so it does not take you at once', () => {
    const { world, run } = atFight();
    startFight(world);
    const side = doorSides(world)[0]!;
    standInDoor(world, side);
    win(world);
    expect(run.heldDoor).toBe(side);
    wait(world, 30);
    expect(run.transition).toBeNull();
  });

  it('lets you out by a held door once you have pushed at it a while', () => {
    const { world, run } = atFight();
    startFight(world);
    const side = doorSides(world)[0]!;
    standInDoor(world, side);
    win(world);
    const push = { moveX: OUTWARD[side].x, moveY: OUTWARD[side].y };
    const steps = stepsIn(world.tuning.run.doorPushMs);
    // Pushes that stop short do not add up.
    for (let i = 0; i < 3; i++) {
      for (let n = 0; n < steps - 2; n++) press(world, push);
      press(world);
    }
    expect(run.transition).toBeNull();
    for (let n = 0; n <= steps + 1 && !run.transition; n++) press(world, push);
    expect(run.transition).toMatchObject({ side });
  });

  it('counts the damage of every hit', () => {
    const { world, run } = makeRun(1, false);
    const { x, y } = world.player;
    spawnBullet(world.enemyBullets, x, y, 0, 0, 5, { ...PLAIN_BULLET, damage: 2 });
    press(world);
    expect(run.stats.damageTaken).toBe(2);
    expect(world.tally.playerHits).toBe(1);
  });
});

describe('parts from fights', () => {
  it('come from at least every second fight, by the pity count', () => {
    const { world, run } = makeRun(1);
    const left: number[] = [];
    for (const { id, kind } of run.map.rooms) {
      if (kind !== 'fight') continue;
      goTo(world, id);
      const before = world.floor.nextId;
      win(world);
      left.push(world.floor.nextId - before);
    }
    expect(left).toEqual(left.map((_, i) => i % 2));
  });

  it('start the count again whenever one drops by itself', () => {
    const { world, run } = atFight();
    startFight(world);
    setLoot(world, 1);
    win(world);
    expect(run.dryClears).toBe(0);
    // One from every kill, and one more for winning.
    expect(world.floor.items).toHaveLength(run.stats.kills + 1);
  });

  it('always come from an elite room', () => {
    let seed = 1;
    while (roomOf(makeRun(seed).run, 'elite') === undefined) seed += 1;
    const { world, run } = makeRun(seed);
    goTo(world, roomOf(run, 'elite')!);
    win(world);
    expect(world.floor.items).toHaveLength(1);
  });
});

describe('losing', () => {
  it('ends the run a moment after the mech goes down, and then only the clock moves', () => {
    const { world, run } = makeRun(1, false);
    goTo(world, roomOf(run, 'fight')!);
    startFight(world);
    world.player.armour.downFor = 0;
    // resetDelayMs is 60 steps.
    wait(world, 59);
    expect(run.ended).toBeNull();
    wait(world, 1);
    expect(run.ended).toBe('lost');
    const still = () =>
      JSON.stringify([run, world.enemies, world.enemyBullets.x, world.rng, world.player]);
    const before = still();
    const tick = world.tick;
    for (let i = 0; i < 50; i++) {
      step(world, { ...NO_INPUT, moveX: 1, fire: true, dash: true, interact: true });
    }
    expect(still()).toBe(before);
    expect(world.tick).toBe(tick + 50);
  });

  it('happens to a mech that stands and takes it, in a fight', () => {
    const { world, run } = makeRun(1, false);
    goTo(world, roomOf(run, 'fight')!);
    for (let i = 0; i < 60 * 120 && !run.ended; i++) press(world);
    expect(run.ended).toBe('lost');
    expect(run.stats.damageTaken).toBeGreaterThanOrEqual(6);
  });
});

describe('an enemy the debug panel adds', () => {
  it('keeps the bay shut in a cleared room, and is gone when you leave', () => {
    const { world, run } = makeRun(1);
    dropPart(world.floor, 'scanner', world.player, false, world.tuning.salvage);
    const def = world.content.enemies.get('husk')!;
    world.enemies.push(createEnemy(99, def, { x: 60, y: 60 }, 0, world.rng));
    press(world, { interact: true });
    expect(world.refit).toBeNull();
    leaveBy(world, doorSides(world)[0]!);
    expect(world.enemies).toEqual([]);
    expect(run.phase).not.toBe('fighting');
  });
});
