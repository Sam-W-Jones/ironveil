import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import type { RoomKind } from '../../src/data/schemas';
import { healthOf } from '../../src/sim/enemies';
import { doorZones, isLocked, zoneRect } from '../../src/sim/doors';
import { SIDES, type RoomId, type Side } from '../../src/sim/map';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import type { Run } from '../../src/sim/runState';
import { createWorld, step, type World } from '../../src/sim/world';

/** Shared by the run's tests: a run, and quick ways round it. */

/** A run with its own copies of the shipped tuning and content. Nothing can hurt you unless a test says so. */
export function makeRun(seed: number, invulnerable = true): { world: World; run: Run } {
  const world = createWorld({
    seed,
    tuning: defaultTuning(),
    content: loadBuiltInContent(),
    mode: 'run',
    invulnerable,
  });
  // Every kill and every win rolls for a part, which would change what lies on the floor.
  setLoot(world, 0);
  return { world, run: world.run! };
}

/** Sets the chance that a kill, or winning an ordinary fight, leaves a part. What bosses and bays give stays. */
export function setLoot(world: World, chance: number): void {
  for (const loot of world.content.loot.values()) {
    for (const source of ['enemy', 'elite'] as const) loot[source].chance = chance;
  }
}

/** Takes one step with these keys, and none of the rest. */
export const press = (world: World, keys: Partial<PlayerInput> = {}): void =>
  step(world, { ...NO_INPUT, ...keys });

export function wait(world: World, steps: number): void {
  for (let i = 0; i < steps; i++) press(world);
}

/** Puts the mech somewhere, as if it had walked there. */
export function stand(world: World, x: number, y: number): void {
  Object.assign(world.player, { x, y, prevX: x, prevY: y });
}

/** Puts the mech in the middle of the door in this wall, whether or not there is one. */
export function standInDoor(world: World, side: Side): void {
  const { x, y, w, h } = zoneRect(world.arena, side, world.tuning.run);
  stand(world, x + w / 2, y + h / 2);
}

/** The walls of the current room that have a door. */
export const doorSides = (world: World): Side[] => doorZones(world).map(({ side }) => side);

/** Where the mech is. */
export const place = ({ player }: World) => ({ x: player.x, y: player.y });

/** Lets the dark between two rooms pass. */
export function arrive(world: World): void {
  for (let i = 0; i < 600 && world.run!.transition; i++) press(world);
}

/** Leaves by one of the room's doors, and arrives in the next room. */
export function leaveBy(world: World, side: Side): void {
  standInDoor(world, side);
  press(world);
  arrive(world);
}

/** The room of this kind, or the first of them. Undefined when the sector has none. */
export const roomOf = (run: Run, kind: RoomKind): RoomId | undefined =>
  run.map.rooms.find((room) => room.kind === kind)?.id;

/** The walls to leave by, one room after another, to get from the current room to another. */
export function routeTo(run: Run, to: RoomId): Side[] {
  const routes = new Map<RoomId, Side[]>([[run.roomId, []]]);
  for (const [id, route] of routes) {
    for (const side of SIDES) {
      const next = run.map.rooms[id]!.doors[side];
      if (next !== undefined && !routes.has(next)) routes.set(next, [...route, side]);
    }
  }
  return routes.get(to)!;
}

/**
 * Takes the room's fight as won, with no fight: no prize, no kills, no clear
 * counted, as if one had walked through a room that has none. Its doors open.
 */
export function waive(world: World): void {
  const run = world.run!;
  run.rooms[run.roomId]!.cleared = true;
  Object.assign(run, { phase: 'cleared', phaseAge: 0 });
}

/** Goes to a room, through others as if their fights were not there: a room with one is locked behind you until it is won. */
export function goTo(world: World, to: RoomId): void {
  for (const side of routeTo(world.run!, to)) {
    if (isLocked(world.run!)) waive(world);
    leaveBy(world, side);
  }
}

/** Waits for the room's fight to start and its first wave to come. */
export function startFight(world: World): void {
  for (let i = 0; i < 600 && world.run!.phase !== 'fighting'; i++) press(world);
}

/** Kills everything the room sends until its fight is won. */
export function win(world: World): void {
  startFight(world);
  for (let i = 0; i < 6000 && world.run!.phase === 'fighting'; i++) {
    for (const enemy of world.enemies) enemy.harm = healthOf(enemy);
    press(world);
  }
}
