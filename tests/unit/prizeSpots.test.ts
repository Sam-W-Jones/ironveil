import { describe, expect, it } from 'vitest';
import { circleTouchesRect } from '../../src/sim/collision';
import { zoneRect } from '../../src/sim/doors';
import { mechStats } from '../../src/sim/build';
import { payElite, payPrize } from '../../src/sim/prizes';
import { visit } from '../../src/sim/run';
import { clearFloor } from '../../src/sim/salvage';
import { SIDES } from '../../src/sim/map';
import { goTo, makeRun, stand } from './runWorlds';

/**
 * Where a prize lies (loot.ts, freeSpot): wherever the last enemy fell, so
 * the part may not be in cover, off the floor, on a door or on another part.
 * Tried for every layout the content has, with the last enemy falling at
 * every 24th pixel of the floor that is not cover.
 */

const inside = (r: { x: number; y: number; w: number; h: number }, x: number, y: number) =>
  x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

describe('where a prize part lies', () => {
  it('is on the floor, off cover and doors, and clear of its twin, for every layout', () => {
    const { world, run } = makeRun(5);
    const seen = new Set<string>();
    let tried = 0;
    for (let sector = 0; sector < world.content.sectors.length; sector++) {
      visit(world, sector, 'fight');
      for (const room of run.map.rooms) {
        const twin = room.kind === 'elite' || (room.kind === 'fight' && room.prize !== 'repair');
        if (!twin || seen.has(room.templateId + room.kind)) continue;
        seen.add(room.templateId + room.kind);
        goTo(world, room.id);
        const { arena, tuning } = world;
        const stats = mechStats(
          world.player.build,
          world.content,
          tuning,
          world.player.armour.offline,
        );
        const { floor } = arena;
        const zones = SIDES.filter((side) => room.doors[side] !== undefined).map((side) =>
          zoneRect(arena, side, tuning.run),
        );
        for (const mech of [
          { x: floor.x + floor.w / 2, y: floor.y + floor.h / 2 },
          { x: floor.x + 60, y: floor.y + 60 },
        ]) {
          for (let x = floor.x + 6; x < floor.x + floor.w; x += 24) {
            for (let y = floor.y + 6; y < floor.y + floor.h; y += 24) {
              if (arena.cover.some((block) => circleTouchesRect(x, y, 6, block))) continue;
              stand(world, mech.x, mech.y);
              clearFloor(world.floor);
              if (room.kind === 'elite') payElite(world, run, { x, y });
              else {
                (room as { prize: string }).prize = 'cache';
                payPrize(world, run, stats, { x, y });
              }
              const { items } = world.floor;
              const where = `${room.templateId} ${room.kind} from ${x},${y}`;
              expect(items, where).toHaveLength(2);
              for (const item of items) {
                expect(inside(floor, item.x, item.y), `${where} off the floor`).toBe(true);
                for (const block of arena.cover) {
                  expect(inside(block, item.x, item.y), `${where} in cover`).toBe(false);
                }
                for (const zone of zones) {
                  expect(inside(zone, item.x, item.y), `${where} on a door`).toBe(false);
                }
              }
              const [a, b] = items;
              expect(
                Math.hypot(a!.x - b!.x, a!.y - b!.y),
                `${where} one on the other`,
              ).toBeGreaterThanOrEqual(tuning.salvage.ringRadius);
              tried += 1;
            }
          }
        }
      }
    }
    expect(seen.size).toBeGreaterThan(8);
    expect(tried).toBeGreaterThan(1000);
  });
});
