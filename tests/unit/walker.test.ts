import { describe, expect, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import type { Point } from '../../src/data/schemas';
import { circleTouchesRect } from '../../src/sim/collision';
import { NO_INPUT } from '../../src/sim/player';
import { dropPart } from '../../src/sim/salvage';
import { step } from '../../src/sim/world';
import { Pilot } from '../balance/pilot';
import { PilotWalker } from '../balance/pilotParts';
import { worth } from '../balance/pilotWorth';
import { RunWalker } from '../balance/runWalk';
import { SKILLS } from '../balance/skills';
import { distance, openRoom, put, roomWith } from './foes';
import { makeRun, waive } from './runWorlds';

/** How the bots walk round cover, and what the pilot does in the bay and with an arm of each sort. */

// Two blocks that touch at a corner, as the stepped rooms have them, and a third a little off.
const STEPPED = [
  { x: 320, y: 260, w: 80, h: 80 },
  { x: 400, y: 340, w: 80, h: 80 },
  { x: 480, y: 420, w: 80, h: 80 },
];

/** Whether a walker that starts at `you` comes to `goal` within ten seconds. */
function arrives(you: Point, goal: Point): boolean {
  const world = openRoom({ cover: STEPPED, you });
  const walker = new RunWalker(world);
  for (let i = 0; i < 600; i++) {
    const { x, y } = walker.toward(goal);
    step(world, { ...NO_INPUT, moveX: x, moveY: y });
    if (distance(world.player, goal) < 30) return true;
  }
  return false;
}

describe('the walker', () => {
  it('backs out of the corner between two blocks', () => {
    for (const goal of [
      { x: 100, y: 420 },
      { x: 300, y: 700 },
      { x: 600, y: 800 },
      { x: 900, y: 200 },
    ]) {
      expect(arrives({ x: 414, y: 326 }, goal), `${goal.x},${goal.y}`).toBe(true);
      expect(arrives({ x: 386, y: 354 }, goal), `${goal.x},${goal.y}`).toBe(true);
    }
  });

  it('goes round from anywhere it can stand between them', () => {
    const goal = { x: 140, y: 500 };
    for (let x = 344; x <= 456; x += 6) {
      for (let y = 284; y <= 396; y += 6) {
        const blocked = STEPPED.some((block) => circleTouchesRect(x, y, 14, block));
        if (!blocked) expect(arrives({ x, y }, goal), `${x},${y}`).toBe(true);
      }
    }
  });
});

describe('the pilot in the bay', () => {
  /** Lets it walk about until it has left the bay, and says how it stands. */
  function visitBay(fixed = false, scrap = 0) {
    const { world, run } = makeRun(3);
    waive(world);
    run.scrap = scrap;
    // One it has no use for, and one it wants.
    for (const id of ['spotter-drone', 'charge-lance'])
      dropPart(world.floor, id, world.player, false, world.tuning.salvage);
    const walker = new PilotWalker(world, false, fixed);
    let opened = 0;
    for (let i = 0; i < 900 && !run.transition; i++) {
      const before = world.refit;
      step(
        world,
        walker.input(() => NO_INPUT),
      );
      if (world.refit && !before) opened += 1;
    }
    return { world, run, opened };
  }

  it('fits what gains, strips what is left, and spends the scrap on upgrades', () => {
    const { world, run, opened } = visitBay(false, 25);
    expect(Object.values(world.player.build).join()).toContain('charge-lance');
    expect(world.floor.items).toEqual([]);
    expect(world.tally.partsStripped).toBeGreaterThan(0);
    expect(world.tally.partsUpgraded).toBeGreaterThanOrEqual(2);
    expect(run.scrap).toBeLessThan(world.tuning.scrap.upgradeCost);
    // It does all of it at one visit, and does not come back for what it has seen.
    expect(opened).toBe(1);
  });

  it('leaves everything as it was when it is to keep its parts', () => {
    const { world, run } = visitBay(true, 25);
    const { partsFitted, partsStripped, partsUpgraded } = world.tally;
    expect([partsFitted, partsStripped, partsUpgraded, run.scrap]).toEqual([0, 0, 0, 25]);
  });

  it('counts an arm that strikes as one, not as a gun that charges', () => {
    const content = loadBuiltInContent();
    const of = (id: string): number => worth(content.parts.get(id), content);
    for (const id of ['pile-driver', 'arc-blade', 'rip-saw', 'shock-maul']) {
      expect(of(id), id).toBeGreaterThan(1);
      expect(of(id), id).toBeLessThan(of('autocannon'));
    }
    expect(of('charge-lance')).toBeGreaterThan(of('autocannon'));
  });
});

describe('the pilot with a gun and an arm that strikes', () => {
  /** How far off the enemy's edge was as each of its arms acted, over ten seconds. */
  function plays(at: number) {
    const world = roomWith({ leftArm: 'pile-driver', rightArm: 'charge-lance' });
    const enemy = put(world, 'sentry', { x: at, y: 450 });
    const pilot = new Pilot(world, SKILLS.practised, 1);
    const { armShots } = world.tally;
    const acted = { leftArm: [] as number[], rightArm: [] as number[] };
    for (let i = 0; i < 600 && world.enemies.includes(enemy); i++) {
      const before = { ...armShots };
      step(world, pilot.fightInput());
      for (const arm of ['leftArm', 'rightArm'] as const)
        if (armShots[arm] > before[arm])
          acted[arm].push(distance(world.player, enemy) - enemy.def.radius);
    }
    return acted;
  }

  it('shoots from as far as the gun likes, without walking up first', () => {
    const { rightArm } = plays(700);
    expect(rightArm.length).toBeGreaterThan(0);
    expect(Math.max(...rightArm)).toBeGreaterThan(200);
  });

  it('strikes what is within its reach', () => {
    const { leftArm } = plays(262);
    expect(Math.min(...leftArm)).toBeLessThan(70);
  });
});
