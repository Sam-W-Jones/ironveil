import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';

import { BossGlance, shiftToShow } from '../../src/game/bossGlance';
import { isActive } from '../../src/sim/enemy';
import { arrivalAt } from '../../src/sim/doors';
import type { Side } from '../../src/sim/map';
import { NO_INPUT } from '../../src/sim/player';
import { visit } from '../../src/sim/run';
import { createWorld, step, type World } from '../../src/sim/world';

/** The view goes to a boss that wakes out of sight (plan, Phase 7: a boss arrives in view). */

const { bossLookKeep } = tuning.camera;
const { width, height } = tuning.view;
const FRAME = 1000 / 60;

/** The Turnstile's room as it begins to wake, with the mech where one of its doors would leave it. */
function wakingFrom(side: Side): World {
  const world = createWorld({
    ...{ seed: 6, tuning: structuredClone(tuning), content: loadBuiltInContent(), mode: 'run' },
  });
  visit(world, 1, 'boss');
  expect(world.room.id).toBe('ring-hall');
  const { player, arena } = world;
  const { x, y } = arrivalAt(arena, side, tuning.run.arriveInset);
  Object.assign(player, { x, y, prevX: x, prevY: y });
  for (let i = 0; i < 300 && world.enemies.length === 0; i++) step(world, NO_INPUT);
  expect(world.enemies).toHaveLength(1);
  return world;
}

/** How much of its height is in a view centred on `y`, held inside the room, as a share. */
function shareShown({ enemies: [boss], arena }: World, y: number): number {
  const top = Math.max(0, Math.min(arena.height - height, y - height / 2));
  const { radius } = boss!.def;
  const seen = Math.min(top + height, boss!.y + radius) - Math.max(top, boss!.y - radius);
  return Math.max(0, seen) / (2 * radius);
}

describe('the glance at a boss that wakes out of sight', () => {
  it.each(['north', 'south'] as const)('shows most of the Turnstile from the %s door', (side) => {
    const world = wakingFrom(side);
    const { player } = world;
    expect(shareShown(world, player.y)).toBeLessThan(0.2);
    const glance = new BossGlance();
    let by = { x: 0, y: 0 };
    let far = 0;
    let frames = 0;
    for (; !isActive(world.enemies[0]!, tuning.enemies); frames++) {
      step(world, NO_INPUT);
      const last = by.y;
      by = glance.look(world, player, player, FRAME, tuning);
      far = Math.max(far, Math.abs(by.y - last));
      if (frames === 60) expect(shareShown(world, player.y + by.y)).toBeGreaterThan(0.7);
    }
    expect(frames).toBeGreaterThan(90);
    // It goes over smoothly, and the mech stays inside the view.
    expect(far).toBeLessThan(20);
    expect(Math.abs(by.y)).toBeLessThanOrEqual(height / 2 - bossLookKeep);
    // Awake, it is on its own, and the view is yours again.
    for (let i = 0; i < 120; i++) by = glance.look(world, player, player, FRAME, tuning);
    expect(Math.hypot(by.x, by.y)).toBeLessThan(1);
  });

  it.each(['west', 'east'] as const)(
    'leaves the view alone from the %s door, where it is in sight',
    (side) => {
      const world = wakingFrom(side);
      const glance = new BossGlance();
      for (let i = 0; i < 60; i++) {
        expect(glance.look(world, world.player, world.player, FRAME, tuning)).toEqual({
          x: 0,
          y: 0,
        });
      }
    },
  );
});

describe('shiftToShow', () => {
  const [view, spare] = [
    { size: width, arena: 3000 },
    { room: 100, keep: 40 },
  ];

  it('moves no further than it takes, and not at all for what is in view', () => {
    expect(shiftToShow({ middle: 1000, mech: 1000, at: 1300 }, view, spare)).toBe(0);
    expect(shiftToShow({ middle: 1000, mech: 1000, at: 1400 }, view, spare)).toBe(20);
    expect(shiftToShow({ middle: 1000, mech: 1000, at: 600 }, view, spare)).toBe(-20);
  });

  it('keeps the mech in the view, however far off the other is', () => {
    expect(shiftToShow({ middle: 1000, mech: 1000, at: 2900 }, view, spare)).toBe(440);
    // The lean toward the pointer counts too.
    expect(shiftToShow({ middle: 1080, mech: 1000, at: 2900 }, view, spare)).toBe(360);
  });

  it('counts from where the walls hold the view', () => {
    expect(shiftToShow({ middle: 200, mech: 200, at: 800 }, view, spare)).toBe(0);
    expect(shiftToShow({ middle: 200, mech: 200, at: 1000 }, view, spare)).toBe(420);
  });
});
