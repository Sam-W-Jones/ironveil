import { healthOf, type Enemy } from '../src/sim/enemies';
import { arrivalAt, doorZones } from '../src/sim/doors';
import { NO_INPUT, type PlayerInput } from '../src/sim/player';
import { visit } from '../src/sim/run';
import { step, type World } from '../src/sim/world';

/** More than it takes for any boss to come, or to begin to fall. */
const LONG = 600;

/**
 * The first of the runs, by seed, that meets this boss, in the room it fights
 * in, as the doors lock. You stand in the middle of it, or have walked
 * in by its door.
 */
export function runThatMeets(
  boss: string,
  seed: number,
  begin: (seed: number) => World,
  walks = false,
): World {
  for (let next = seed; next < seed + 40; next++) {
    const world = begin(next);
    for (const sector of world.content.sectors.keys()) {
      visit(world, sector, 'boss');
      const run = world.run;
      if (run?.map.rooms.find(({ id }) => id === run.roomId)?.encounterId !== boss) continue;
      const input = walks ? walkIn(world) : NO_INPUT;
      for (let i = 0; i < LONG && run.phase === 'arriving'; i++) step(world, input);
      return world;
    }
  }
  throw new Error(`no run meets ${boss}`);
}

/** Stands your mech at the room's door as it comes in there. Returns the keys that walk it on. */
function walkIn(world: World): PlayerInput {
  const { player, arena, tuning } = world;
  const side = doorZones(world)[0]?.side;
  if (!side) return NO_INPUT;
  const { x, y, aim } = arrivalAt(arena, side, tuning.run.arriveInset);
  Object.assign(player, { x, y, prevX: x, prevY: y, aim });
  return { ...NO_INPUT, moveX: Math.round(Math.cos(aim)), moveY: Math.round(Math.sin(aim)) };
}

/** Destroys the boss here, whole pair or not, as far as the step in which it begins to fall. Returns who that was. */
export function destroy(world: World): readonly Enemy[] {
  const bosses = world.enemies.filter(({ def }) => def.rank === 'boss');
  for (let i = 0; i < LONG && !world.run?.fall; i++) {
    for (const enemy of world.enemies) enemy.harm = healthOf(enemy);
    step(world, NO_INPUT);
  }
  return bosses;
}
