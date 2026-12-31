import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { doorZones, isLocked } from '../../src/sim/doors';
import { OPPOSITE, OUTWARD, SIDES, type RoomId, type Side } from '../../src/sim/map';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { createRng } from '../../src/sim/rng';
import { visit } from '../../src/sim/run';
import { resumeRun, takeSnapshot } from '../../src/sim/snapshot';
import { stepsIn } from '../../src/sim/time';
import { step, type World } from '../../src/sim/world';
import { makeRun, press, standInDoor, waive, win } from './runWorlds';

/**
 * A room whose fight is not won holds you, whatever you press, and lets you go
 * once it is: nothing gets you out early, and nothing keeps you in for good.
 */

/** The current sector's rooms that have a fight. */
const fights = (world: World): RoomId[] =>
  world.run!.map.rooms.filter(({ encounterId }) => encounterId !== null).map(({ id }) => id);

/** Comes into a room by one of its walls as a player does, holding `keys` all the way. */
function comeIn(world: World, room: RoomId, wall: Side, keys: Partial<PlayerInput>): void {
  const run = world.run!;
  const { id } = run.map.rooms[run.map.rooms[room]!.doors[wall]!]!;
  const kind = run.map.rooms[id]!.kind;
  const alike = run.map.rooms
    .filter((each) => each.kind === kind)
    .sort((a, b) => (a.grade ?? 0) - (b.grade ?? 0));
  visit(
    world,
    run.sector,
    kind,
    alike.findIndex((each) => each.id === id),
  );
  if (isLocked(run)) waive(world);
  standInDoor(world, OPPOSITE[wall]);
  // A door you are put down in takes you only once you have stepped off it.
  run.heldDoor = null;
  press(world, keys);
  for (let i = 0; i < 200 && run.transition; i++) press(world, keys);
}

const outOf = (wall: Side) => ({ moveX: OUTWARD[wall].x, moveY: OUTWARD[wall].y });

describe('a locked room', () => {
  it('cannot be left by any of its doors with a dash in the step you arrive, held or pressed', () => {
    for (const sector of [0, 1, 2]) {
      const { world, run } = makeRun(7 + sector);
      visit(world, sector, 'start');
      for (const room of fights(world)) {
        for (const wall of SIDES) {
          if (run.map.rooms[room]!.doors[wall] === undefined) continue;
          run.rooms[room]!.cleared = false;
          comeIn(world, room, wall, { ...outOf(wall), dash: true, interact: true, fire: true });
          expect(run).toMatchObject({ roomId: room, cameBy: wall, transition: null });
          for (let i = 0; i < 50; i++) press(world, { ...outOf(wall), dash: i % 30 < 2 });
          expect(run, `${sector} ${room} ${wall}`).toMatchObject({
            roomId: room,
            transition: null,
          });
        }
      }
    }
  });

  it('holds whatever keys come, until the step its fight is won', () => {
    const { world, run } = makeRun(5);
    const random = createRng(5);
    const next = (): number => random.next();
    const way = (): number => Math.floor(next() * 3) - 1;
    for (const kind of ['fight', 'elite', 'boss'] as const) {
      visit(world, 0, kind);
      const here = run.roomId;
      let keys: PlayerInput = { ...NO_INPUT };
      let steps = 0;
      // Nothing is shot at, so nothing dies.
      for (; steps < 900 && isLocked(run); steps++) {
        if (steps % 12 === 0) {
          const [side] = doorZones(world).filter(() => next() < 0.5);
          // Often it is put down in a door, which is where a way out would be.
          if (side && next() < 0.4) standInDoor(world, side.side);
          keys = { ...NO_INPUT, moveX: way(), moveY: way() };
        }
        step(world, { ...keys, dash: next() < 0.1, interact: next() < 0.2, leave: next() < 0.1 });
        expect(run.roomId).toBe(here);
        expect(run.transition).toBeNull();
        expect(world.refit).toBeNull();
      }
      expect(steps).toBe(900);
      win(world);
      expect(isLocked(run)).toBe(false);
    }
  });

  it('always has a fight that begins, in every room of every sector, so it never holds you for good', () => {
    const delay = stepsIn(defaultTuning().run.fightDelayMs) + 2;
    for (const seed of [1, 2, 3, 4]) {
      const { world, run } = makeRun(seed);
      for (const sector of [0, 1, 2]) {
        visit(world, sector, 'start');
        for (const kind of ['fight', 'elite', 'boss'] as const) {
          for (let nth = 0; visit(world, sector, kind, nth); nth++) {
            expect(isLocked(run)).toBe(true);
            for (let i = 0; i < delay; i++) press(world);
            expect(run.phase).toBe('fighting');
            expect(run.waves.encounter!.waves.length).toBeGreaterThan(0);
            expect(world.enemies.length + run.waves.waiting.length).toBeGreaterThan(0);
          }
        }
      }
    }
  });

  it('opens on one who stands in its door and pushes as the fight is won: soon, not at once', () => {
    const { world, run } = makeRun(1);
    visit(world, 0, 'fight');
    const here = run.roomId;
    const { side } = doorZones(world)[0]!;
    standInDoor(world, side);
    for (let i = 0; i < 6000 && isLocked(run); i++) {
      for (const enemy of world.enemies) enemy.harm = 1e6;
      press(world, outOf(side));
      standInDoor(world, side);
    }
    expect(run).toMatchObject({ phase: 'cleared', roomId: here, transition: null });
    let pushed = 0;
    while (!run.transition && pushed < 200) {
      press(world, outOf(side));
      pushed += 1;
    }
    const wanted = stepsIn(world.tuning.run.doorPushMs);
    expect(pushed).toBeGreaterThan(wanted - 2);
    expect(pushed).toBeLessThan(wanted + 5);
  });

  it('taken up from a save there, plays on step for step as it would have', () => {
    const { world, run } = makeRun(9);
    visit(world, 0, 'fight');
    for (let i = 0; i < 20; i++) press(world);
    expect(run.phase).toBe('arriving');
    const again = resumeRun(
      { tuning: defaultTuning(), content: world.content, invulnerable: true },
      takeSnapshot(world)!,
    );
    const random = createRng(9);
    const next = (): number => random.next();
    const { side } = doorZones(world)[0]!;
    for (let i = 0; i < 1200; i++) {
      const keys: Partial<PlayerInput> = {
        ...(i % 200 < 60
          ? outOf(side)
          : { moveX: next() < 0.5 ? -1 : 1, moveY: next() < 0.5 ? -1 : 1 }),
        dash: next() < 0.05,
        fire: true,
        aimAt: { x: 700, y: 400 },
      };
      for (const each of [world, again]) {
        if (i % 200 === 0) standInDoor(each, side);
        press(each, keys);
      }
    }
    const of = ({ run: now, player, rng, tally, tick }: World) => ({
      ...{ ...now, map: null, loot: now!.loot.state, waves: null },
      ...{ player, rng: rng.state, tally, tick },
    });
    expect(of(again)).toEqual(of(world));
    expect(world.tally.doorKnocks).toBeGreaterThan(0);
    // The slam had been before the save, and is not heard again after it.
    expect(world.tally.doorSlams).toBe(1);
  });
});
