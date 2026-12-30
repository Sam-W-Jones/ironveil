import { describe, expect, it } from 'vitest';
import { isPlayerInvulnerable, type World } from '../../src/sim/world';
import { healthOf } from '../../src/sim/enemies';
import { actionFor, worthRefit } from '../../src/sim/interact';
import { bossOf, currentRoom, type Run } from '../../src/sim/runState';
import { dropPart } from '../../src/sim/salvage';
import { stepsIn } from '../../src/sim/time';
import {
  arrive,
  goTo,
  leaveBy,
  makeRun,
  press,
  roomOf,
  routeTo,
  stand,
  startFight,
  wait,
  win,
} from './runWorlds';

/** A run standing in its first sector's salvage bay. */
function atBay(seed = 1) {
  const { world, run } = makeRun(seed);
  goTo(world, roomOf(run, 'bay')!);
  return { world, run };
}

/** A run standing in its first sector's boss room, the fight under way. */
function atBoss(seed = 1) {
  const { world, run } = makeRun(seed);
  goTo(world, roomOf(run, 'boss')!);
  startFight(world);
  return { world, run };
}

/** Puts the mech beside the bench. */
function toBench(world: World): void {
  const { x, y, w, h } = world.arena.bench!;
  stand(world, x + w / 2, y + h + 20);
}

const toLift = (world: World, run: Run): void => stand(world, run.lift!.x, run.lift!.y);

const offered = (world: World): string[] =>
  world.floor.items.flatMap(({ offer, partId }) => (offer ? [partId] : []));

/** Lets the refit bay close. */
function close(world: World): void {
  press(world, { leave: true });
  for (let i = 0; i < 600 && world.refit; i++) press(world);
}

describe('the bench', () => {
  it('repairs every part and pip, once', () => {
    const { world, run } = atBay();
    const { armour } = world.player;
    armour.lost = 3;
    armour.offline.leftArm = true;
    armour.offline.core = true;
    toBench(world);
    expect(actionFor(world)).toBe('repair');
    press(world, { interact: true });
    expect(armour.lost).toBe(0);
    expect(Object.values(armour.offline)).not.toContain(true);
    expect(run.rooms[run.roomId]!.benchUsed).toBe(true);
    expect(world.tally.repairs).toBe(1);
    armour.lost = 1;
    press(world, { interact: true });
    expect(armour.lost).toBe(1);
    expect(world.tally.repairs).toBe(1);
  });

  it('is not used up while nothing needs repair, and E opens the refit instead', () => {
    const { world, run } = atBay();
    toBench(world);
    expect(actionFor(world)).toBe('refit');
    press(world, { interact: true });
    expect(run.rooms[run.roomId]!.benchUsed).toBe(false);
    expect(world.refit).not.toBeNull();
  });

  it('wins over the parts in the room, but not over one nearer than it', () => {
    const { world } = atBay();
    world.player.armour.lost = 1;
    toBench(world);
    expect(actionFor(world)).toBe('repair');
    const { x, y } = world.player;
    // The bench's edge is 20 px away.
    dropPart(world.floor, 'scanner', { x, y: y + 24 }, false, world.tuning.salvage);
    expect(actionFor(world)).toBe('repair');
    dropPart(world.floor, 'scanner', { x, y: y + 10 }, false, world.tuning.salvage);
    expect(actionFor(world)).toBe('refit');
  });

  it('works only from beside it, and stops the mech and bullets as cover does', () => {
    const { world } = atBay();
    world.player.armour.lost = 1;
    const { x, y, w } = world.arena.bench!;
    stand(world, x + w / 2, y - world.tuning.run.benchReach - 2);
    expect(actionFor(world)).not.toBe('repair');
    expect(world.arena.cover).toContain(world.arena.bench);
    for (let i = 0; i < 60; i++) press(world, { moveY: 1 });
    expect(world.player.y).toBeLessThan(y);
    expect(actionFor(world)).toBe('repair');
  });
});

describe('the three offers', () => {
  it('lie on the stands, all different, and none of them on the mech', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { world, run } = atBay(seed);
      const ids = offered(world);
      expect(new Set(ids).size).toBe(3);
      const { build } = world.player;
      for (const id of ids) expect(Object.values(build)).not.toContain(id);
      expect(run.rooms[run.roomId]!.offers).toEqual(ids);
      const spots = world.floor.items.map(({ x, y }) => ({ x, y }));
      expect(spots).toEqual(world.room.bay!.stands);
    }
  });

  it('depend on the seed, not on what you did on the way', () => {
    const one = atBay(5);
    const two = makeRun(5);
    // The same map, by way of a fight.
    const [fight] = two.run.map.rooms.filter(({ kind }) => kind === 'fight');
    goTo(two.world, fight!.id);
    win(two.world);
    goTo(two.world, roomOf(two.run, 'bay')!);
    expect(offered(two.world)).toEqual(offered(one.world));
  });

  it('go once one is fitted, while the part it replaced stays', () => {
    const { world } = atBay();
    world.floor.items.length = 0;
    const [a, b, c] = world.room.bay!.stands;
    for (const [partId, at] of [
      ['scattergun', a],
      ['scanner', b],
      ['pulse', c],
    ] as const) {
      world.floor.items.push({
        id: world.floor.nextId++,
        partId,
        ...at!,
        offline: false,
        offer: true,
      });
    }
    // From across the room.
    press(world, { interact: true });
    press(world, { pickSlot: 'leftArm' });
    press(world, { browse: 1 });
    expect(offered(world)).toHaveLength(3);
    press(world, { confirm: true });
    expect(world.player.build.leftArm).toBe('scattergun');
    expect(world.floor.items.map(({ partId, offer }) => [partId, offer])).toEqual([
      ['autocannon', undefined],
    ]);
    expect(world.run!.stats.partsFitted).toBe(1);
    expect(world.tally.partsFitted).toBe(1);
  });

  it('are still there if you leave them and come back, and not set out twice', () => {
    const { world, run } = atBay();
    const before = [...world.floor.items];
    const bay = run.roomId;
    const [side] = routeTo(run, 0);
    leaveBy(world, side!);
    goTo(world, bay);
    expect(world.floor.items).toEqual(before);
  });

  it('never go to make room for other parts', () => {
    const { world } = atBay();
    world.tuning.salvage.maxOnFloor = 2;
    for (let i = 0; i < 5; i++) {
      dropPart(world.floor, 'scanner', world.player, false, world.tuning.salvage);
    }
    expect(offered(world)).toHaveLength(3);
    expect(world.floor.items).toHaveLength(5);
  });
});

describe('E on a part in a run', () => {
  /** A run in a fight room, with a part in the far corner. */
  function withPart() {
    const { world, run } = makeRun(1);
    const room = roomOf(run, 'fight')!;
    // A repair lays down no part of its own, so the scanner is the only one.
    (run.map.rooms[room] as { prize: string }).prize = 'repair';
    goTo(world, room);
    dropPart(world.floor, 'scanner', { x: 40, y: 40 }, false, world.tuning.salvage);
    return { world, run };
  }

  it('waits for the fight: before it, during it and between its waves', () => {
    const { world, run } = withPart();
    expect(run.phase).toBe('arriving');
    press(world, { interact: true });
    expect(world.refit).toBeNull();
    startFight(world);
    while (run.phase === 'fighting') {
      press(world, { interact: true });
      expect(world.refit).toBeNull();
      for (const enemy of world.enemies) enemy.harm = healthOf(enemy);
      // The enemies go in this step, and the next wave, if any, comes with it.
      press(world);
    }
    press(world, { interact: true });
    expect(world.refit).toMatchObject({ selected: 'head' });
  });

  it('opens on the nearest part, however far, and in a room with none on what you wear', () => {
    const { world, run } = withPart();
    win(world);
    const { x, y } = world.player;
    dropPart(world.floor, 'pulse', { x: x + 200, y }, false, world.tuning.salvage);
    press(world, { interact: true });
    expect(world.refit).toMatchObject({ selected: 'back' });
    const { steps } = run.stats;
    wait(world, 20);
    close(world);
    expect(run.stats.steps).toBe(steps);
    world.floor.items.length = 0;
    // You may still have an upgrade to make, but the prompt only shows when you do.
    expect(actionFor(world)).toBe('refit');
    expect(worthRefit(world)).toBe(false);
    press(world, { interact: true });
    expect(world.refit).toMatchObject({ salvageId: null });
  });
});

describe('the boss room', () => {
  it('has a boss, and gives two parts, half the pips and a lift when it is won', () => {
    const { world, run } = atBoss();
    const boss = bossOf(world)!;
    expect(boss.def.id).toBe('gatekeeper');
    expect(run.lift).toBeNull();
    // Three pips, so half of them is two, rounded up.
    world.player.armour.lost = 3;
    boss.harm = boss.def.health;
    press(world);
    // It comes apart first: the fight is not won until its fall is over.
    expect(run.phase).toBe('fighting');
    expect(world.floor.items).toHaveLength(0);
    wait(world, Math.ceil(stepsIn(world.tuning.run.bossFallMs)));
    expect(run.phase).toBe('cleared');
    expect(world.player.armour.lost).toBe(1);
    expect(run.lift).toEqual(world.room.lift);
    expect(world.floor.items).toHaveLength(2);
    const [one, two] = world.floor.items;
    expect(one!.partId).not.toBe(two!.partId);
    for (const { x, y } of world.floor.items) {
      expect(Math.hypot(x - boss.x, y - boss.y)).toBeCloseTo(boss.def.radius);
    }
  });

  it('keeps its lift for when you come back to it', () => {
    const { world, run } = atBoss();
    win(world);
    const boss = run.roomId;
    const [side] = routeTo(run, 0);
    leaveBy(world, side!);
    expect(run.lift).toBeNull();
    goTo(world, boss);
    expect(run.lift).toEqual(world.room.lift);
  });

  it('goes down to the next sector from the lift, build, damage and all', () => {
    const { world, run } = atBoss();
    win(world);
    world.floor.items.length = 0;
    const { player } = world;
    player.build.head = 'scanner';
    player.armour.lost = 1;
    player.armour.offline.legs = true;
    stand(world, run.lift!.x + world.tuning.run.liftRadius + 1, run.lift!.y);
    expect(actionFor(world)).not.toBe('ride');
    toLift(world, run);
    expect(actionFor(world)).toBe('ride');
    press(world, { interact: true });
    expect(run.transition).toEqual({ age: 0, to: 0, side: null, swapped: false });
    expect(world.tally.liftRides).toBe(1);
    arrive(world);
    expect(run).toMatchObject({ sector: 1, roomId: 0, phase: 'quiet', cameBy: null, lift: null });
    expect(run.map.sectorId).toBe('middle-halls');
    expect(run.rooms.filter(({ visited }) => visited)).toHaveLength(1);
    expect(currentRoom(run).kind).toBe('start');
    expect({ x: player.x, y: player.y }).toEqual(world.room.playerStart);
    expect(player.build.head).toBe('scanner');
    expect(player.armour).toMatchObject({ lost: 1, offline: { legs: true } });
    expect(world.floor.items).toEqual([]);
  });

  it('wins the run from the last lift', () => {
    const { world, run } = makeRun(1);
    for (let sector = 0; sector < 3; sector++) {
      expect(run.sector).toBe(sector);
      goTo(world, roomOf(run, 'boss')!);
      win(world);
      world.floor.items.length = 0;
      toLift(world, run);
      press(world, { interact: true });
      arrive(world);
    }
    expect(run.ended).toBe('won');
    expect(world.tally.liftRides).toBe(3);
    expect(run.stats.roomsCleared).toBe(3);
    expect(isPlayerInvulnerable(world)).toBe(true);
    const { steps } = run.stats;
    wait(world, 10);
    expect(run.stats.steps).toBe(steps);
  });
});

describe("the next sector's map", () => {
  it('is the same however you fought in the one before', () => {
    const next = (fights: number) => {
      const { world, run } = makeRun(9);
      const rooms = run.map.rooms.filter(({ kind }) => kind === 'fight').slice(0, fights);
      for (const { id } of rooms) {
        goTo(world, id);
        win(world);
      }
      goTo(world, roomOf(run, 'boss')!);
      win(world);
      world.floor.items.length = 0;
      toLift(world, run);
      press(world, { interact: true });
      arrive(world);
      return run.map;
    };
    expect(next(3)).toEqual(next(0));
  });
});
