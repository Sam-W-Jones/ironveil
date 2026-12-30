import { cratesOf } from '../src/sim/crates';
import { STEPS_PER_SECOND } from '../src/sim/time';
import type { World } from '../src/sim/world';

/**
 * Puts made-up crates in the room of a dev page. `list` is one after another
 * with `;` between them, each `x,y,w,h,lost,since`: its block, how much of its
 * health is lost, from 0 to 1, and how many seconds ago it broke, if it has.
 */
export function putCrates(world: World, list: string | null): void {
  if (!list) return;
  const made = list.split(';').map((one) => one.split(',').map(Number));
  const crates = made.map(([x = 0, y = 0, w = 40, h = 40]) => ({ x, y, w, h }));
  world.arena = { ...world.arena, crates, cover: [...world.arena.cover, ...crates] };
  world.crates = cratesOf(world.arena, []);
  made.forEach(([, , , , lost = 0, since], i) => {
    const crate = world.crates[i];
    crate.damage = lost * world.tuning.crates.health;
    if (since !== undefined) crate.sinceBroken = Math.round(since * STEPS_PER_SECOND);
  });
}
