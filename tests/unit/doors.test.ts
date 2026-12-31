import { describe, expect, it } from 'vitest';
import { PLAIN_BULLET, spawnBullet } from '../../src/sim/bullets';
import { doorZones } from '../../src/sim/doors';
import { queryBulletGrid } from '../../src/sim/grid';
import { OPPOSITE } from '../../src/sim/map';
import { currentRoom, darkness } from '../../src/sim/runState';
import { dropPart } from '../../src/sim/salvage';
import {
  arrive,
  doorSides,
  goTo,
  leaveBy,
  makeRun,
  place,
  press,
  stand,
  standInDoor,
  wait,
  waive,
} from './runWorlds';

describe('going through a door', () => {
  it('goes dark, swaps the rooms in the middle, and lights up again', () => {
    const { world, run } = makeRun(1);
    const [side] = doorSides(world);
    const to = currentRoom(run).doors[side!]!;
    const before = world.room;
    standInDoor(world, side!);
    press(world);
    expect(run.transition).toEqual({ age: 0, to, side, swapped: false });
    expect(world.tally.doorsOpened).toBe(1);
    const steps = run.stats.steps;
    const seen: number[] = [];
    // 180 ms out is 10.8 steps, so the rooms swap in the 11th.
    for (let i = 1; i <= 10; i++) {
      press(world, { moveX: 1, moveY: 1, fire: true });
      seen.push(darkness(run, world.tuning.run));
      expect(world.room).toBe(before);
    }
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    press(world);
    expect(run.roomId).toBe(to);
    expect(darkness(run, world.tuning.run)).toBeGreaterThan(0.95);
    // And 240 ms in: 25.2 steps in all.
    wait(world, 14);
    expect(run.transition).not.toBeNull();
    wait(world, 1);
    expect(run.transition).toBeNull();
    expect(darkness(run, world.tuning.run)).toBe(0);
    // None of that was playing.
    expect(run.stats.steps).toBe(steps);
    expect(world.playerBullets.count).toBe(0);
  });

  it('puts the mech just inside the opposite door, facing in, and off its zone', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const { world, run } = makeRun(seed);
      const from = run.roomId;
      const side = doorSides(world)[0]!;
      leaveBy(world, side);
      const { floor } = world.arena;
      const inset = world.tuning.run.arriveInset;
      const { x, y, aim, prevX, prevY } = world.player;
      const away = {
        north: y - floor.y,
        south: floor.y + floor.h - y,
        west: x - floor.x,
        east: floor.x + floor.w - x,
      };
      const cameBy = OPPOSITE[side];
      expect(away[cameBy]).toBe(inset);
      expect([prevX, prevY]).toEqual([x, y]);
      // Facing away from the wall it came by.
      const ahead = { x: x + Math.cos(aim) * 10, y: y + Math.sin(aim) * 10 };
      const toWall = {
        north: ahead.y - floor.y,
        south: floor.y + floor.h - ahead.y,
        west: ahead.x - floor.x,
        east: floor.x + floor.w - ahead.x,
      };
      expect(toWall[cameBy]).toBeCloseTo(inset + 10);
      expect(run.cameBy).toBe(cameBy);
      expect(doorZones(world).find((zone) => zone.cameBy)).toMatchObject({
        side: cameBy,
        to: from,
      });
      wait(world, 5);
      expect(run.transition).toBeNull();
    }
  });

  it('goes back by the same door, and remembers what lay there', () => {
    const { world, run } = makeRun(1);
    const side = doorSides(world)[0]!;
    const spot = { x: world.room.playerStart.x, y: world.room.playerStart.y };
    dropPart(world.floor, 'scanner', spot, true, world.tuning.salvage);
    leaveBy(world, side);
    // The way back is shut in a room whose fight is not won.
    waive(world);
    expect(world.floor.items).toEqual([]);
    dropPart(world.floor, 'pulse', world.player, false, world.tuning.salvage);
    leaveBy(world, OPPOSITE[side]);
    expect(run.roomId).toBe(0);
    expect(world.floor.items).toMatchObject([{ id: 0, partId: 'scanner', ...spot, offline: true }]);
    leaveBy(world, side);
    expect(world.floor.items).toMatchObject([{ id: 1, partId: 'pulse' }]);
  });

  it('does nothing until you step off a door you are already standing in', () => {
    const { world, run } = makeRun(1);
    // So close to the wall that the mech arrives in the zone.
    world.tuning.run.arriveInset = 40;
    world.tuning.run.doorDepth = 60;
    const side = doorSides(world)[0]!;
    leaveBy(world, side);
    waive(world);
    const there = run.roomId;
    expect(run.heldDoor).toBe(OPPOSITE[side]);
    wait(world, 10);
    expect(run.roomId).toBe(there);
    expect(run.transition).toBeNull();
    const { x, y } = place(world);
    stand(world, world.arena.width / 2 + 90, world.arena.height / 2 + 90);
    wait(world, 1);
    expect(run.heldDoor).toBeNull();
    stand(world, x, y);
    wait(world, 1);
    expect(run.transition).toMatchObject({ to: 0, side: OPPOSITE[side] });
  });

  it('keeps the dash, the pulse, the heat and the damage of the mech', () => {
    const { world } = makeRun(1);
    const { player } = world;
    player.build.back = 'pulse';
    player.armour.lost = 2;
    player.armour.offline.leftArm = true;
    for (let i = 0; i < 20; i++) press(world, { fire: true, ability: i === 0, dash: i === 10 });
    const side = doorSides(world)[0]!;
    standInDoor(world, side);
    press(world);
    const kept = () =>
      structuredClone([player.dash, player.backs.back.pulse, player.weapon, player.armour]);
    const before = kept();
    arrive(world);
    expect(world.player).toBe(player);
    expect(kept()).toEqual(before);
  });

  it('finds bullets in rooms of any size, and makes no new grid for one it has covered', () => {
    const { world, run } = makeRun(3);
    const grids = new Set<object>();
    const tour = () => {
      for (const { id } of run.map.rooms) {
        goTo(world, id);
        grids.add(world.enemyGrid);
        const { width, height } = world.arena;
        spawnBullet(world.enemyBullets, width - 60, height - 60, 0, 0, 5, PLAIN_BULLET);
        press(world);
        const found = world.found;
        const at = queryBulletGrid(
          world.enemyGrid,
          world.enemyBullets,
          width - 60,
          height - 60,
          4,
          found,
        );
        expect(at).toBe(1);
      }
    };
    tour();
    const made = grids.size;
    tour();
    expect(grids.size).toBe(made);
  });
});
