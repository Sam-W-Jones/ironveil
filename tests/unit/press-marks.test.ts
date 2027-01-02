import { describe, expect, it } from 'vitest';
import { putPart, type Build } from '../../src/sim/build';
import { lockLeft } from '../../src/sim/heat';
import { statsOf } from '../../src/sim/world';
import type { SparkBurst } from '../../src/stage/sparks';
import { openRoom } from './foes';
import { strip } from './oddParts';
import { addTarget } from './shootingRange';
import { noteMarks, show } from './stages';

/** How the wait of a slow arm is seen, and what a heavy blow leaves: that each is there when the fight says so, once, and not otherwise. */

const AIM = { x: 760, y: 450 };

function shown(parts: Partial<Build>) {
  const world = openRoom({ you: { x: 600, y: 450 } });
  strip(world);
  for (const [slot, id] of Object.entries(parts)) putPart(world.player.build, slot as 'legs', id);
  const stage = show(world);
  const laid = noteMarks(stage.marks);
  /** One step with the trigger held or free. Returns the arcs round the aim point, the brightest way each has closed. */
  const look = (fire: boolean, cold = true): { angle: number; spread: number }[] => {
    laid.length = 0;
    if (cold) world.player.weapon.heat.value = 0;
    stage.play(1, { fire, aimAt: AIM });
    return laid.filter(({ kind, x, y }) => kind === 'arc' && x === AIM.x && y === AIM.y);
  };
  return { world, look, ...stage };
}

describe('the ring round the point you aim at', () => {
  it('closes over the wait of a slow arm, flares as it is ready, and is gone', () => {
    const { look, world } = shown({ leftArm: 'charge-lance' });
    expect(look(false)).toEqual([]);
    look(true);
    const closed: number[] = [];
    while (world.player.weapon.guns.leftArm.reload > 1) {
      // The whole of its way faintly, and how far it has come.
      const arcs = look(false);
      expect(arcs).toHaveLength(2);
      closed.push(arcs[1]!.spread);
    }
    expect(closed.length).toBeGreaterThan(40);
    expect(closed).toEqual([...closed].sort((a, b) => a - b));
    expect(closed[0]).toBeLessThan(0.4);
    expect(closed.at(-1)).toBeGreaterThan(2.9);
    let flare = 0;
    for (let k = 0; k < 40; k++) if (look(false).length === 1) flare += 1;
    expect(flare).toBeGreaterThan(5);
    expect(look(false)).toEqual([]);
  });

  it('has a side for each of two slow arms, and nothing for one that does not wait', () => {
    const { look } = shown({ leftArm: 'pile-driver', rightArm: 'charge-lance' });
    look(true);
    const sides = new Set(look(false).map(({ angle }) => Math.round(Math.cos(angle))));
    expect(sides).toEqual(new Set([-1, 1]));
    const quick = shown({ leftArm: 'autocannon', rightArm: 'beam-cutter' });
    quick.look(true);
    expect(quick.look(true)).toEqual([]);
  });

  it('stays open while heat has the arm locked', () => {
    const { look, world } = shown({ leftArm: 'charge-lance', rightArm: 'autocannon' });
    const { heat } = world.player.weapon;
    heat.value = statsOf(world).heat.capacity - 1;
    for (let k = 0; k < 20 && heat.lockAge === null; k++) look(true, false);
    expect(heat.lockAge).not.toBeNull();
    while (lockLeft(heat, statsOf(world).heat) > 1) {
      const arcs = look(false, false);
      expect(arcs).toHaveLength(2);
      expect(arcs[1]!.spread).toBeLessThan(Math.PI);
    }
  });
});

describe('a heavy blow', () => {
  /** What one press of this arm throws and burns into the floor, on a screen that draws each step `frames` times. */
  function struck(id: string, far: number | null, frames = 1) {
    const { world, marks, play } = shown({ leftArm: id });
    if (far !== null) addTarget(world, far, 1e6);
    const thrown: SparkBurst[] = [];
    const scorched: number[] = [];
    const { scars } = marks;
    marks.throw = (_, burst) => void thrown.push(burst);
    scars.scorch = (_x, _y, reach) => void scorched.push(reach);
    const aimAt = { x: world.player.x + 60, y: world.player.y };
    play(1, { fire: true, aimAt }, frames);
    play(40, { aimAt }, frames);
    const chips = world.tuning.scars.blowChips;
    return { chips: thrown.filter(({ count }) => count === chips).length, scorched };
  }

  it.each([1, 3])(
    'throws chips once, and a maul scorches the floor: %i frames a step',
    (frames) => {
      expect(struck('pile-driver', 60, frames)).toEqual({ chips: 1, scorched: [] });
      const { chips, scorched } = struck('shock-maul', 60, frames);
      expect([chips, scorched.length]).toEqual([1, 1]);
    },
  );

  it('of a ram that meets nothing throws none', () => {
    expect(struck('pile-driver', null).chips).toBe(0);
  });
});
