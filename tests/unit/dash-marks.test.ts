import { describe, expect, it } from 'vitest';
import { NO_INPUT } from '../../src/sim/player';
import { stepsIn } from '../../src/sim/time';
import { step, type World } from '../../src/sim/world';
import { fitDash } from './oddParts';
import { noteMarks, show } from './stages';
import { makeWorld } from './worlds';

/** What a dash leaves, and the blow it can end in, as the stage draws them. */

const FIRE = { what: 'fire', radius: 24, ms: 1000, damage: 1, everyMs: 400 };

/** An empty room, with a dash that has these fields. */
function shown(dash: Record<string, unknown>): { world: World } & ReturnType<typeof show> {
  const world = makeWorld(1, 0);
  world.arena = { ...world.arena, cover: [] };
  fitDash(world, dash);
  return { world, ...show(world) };
}

const dashOnce = { moveX: 1, dash: true };

describe('floor a dash has left burning', () => {
  it('is lit where the simulation has it, as wide as it burns, until it is out', () => {
    const { world, marks, play } = shown({ leaves: FIRE });
    const lit: { x: number; y: number; radius: number }[] = [];
    const { onFloor } = marks;
    marks.onFloor = (x, y, radius, look, share) => {
      if (radius === FIRE.radius) lit.push({ x, y, radius });
      onFloor.call(marks, x, y, radius, look, share);
    };
    play(1, dashOnce);
    play(20);
    lit.length = 0;
    play(1);
    expect(world.fires.length).toBeGreaterThan(2);
    expect(lit).toEqual(world.fires.map(({ x, y, radius }) => ({ x, y, radius })));
    play(stepsIn(FIRE.ms));
    lit.length = 0;
    play(1);
    expect(lit).toEqual([]);
  });
});

describe('a decoy', () => {
  it('is drawn where it stands, aiming the way you did', () => {
    const { world, marks, play } = shown({ leaves: { what: 'decoy', ms: 1000 } });
    const laid = noteMarks(marks);
    play(1, dashOnce);
    const [decoy] = world.decoys;
    play(10);
    laid.length = 0;
    play(1);
    const arms = laid.filter(
      ({ kind, x, y }) => kind === 'band' && x === decoy!.x && y === decoy!.y,
    );
    expect(arms).toHaveLength(1);
    expect(arms[0]!.angle).toBe(decoy!.aim);
    play(stepsIn(1000));
    laid.length = 0;
    play(1);
    expect(laid.filter(({ kind }) => kind === 'band')).toEqual([]);
  });
});

describe('a dash that ends in a blow', () => {
  const LAND = { radius: 90, damage: 0, shove: 0 };

  it('throws a ring no wider than what it reaches, once, and fades', () => {
    const { world, marks, play } = shown({ land: LAND });
    const laid = noteMarks(marks);
    play(1, dashOnce);
    let steps = 0;
    while (world.tally.dashLandings === 0 && steps++ < 60) play(1);
    const { x, y } = world.player;
    const rings: number[] = [];
    for (let i = 0; i < stepsIn(world.tuning.gear.landMs) + 2; i++) {
      laid.length = 0;
      play(1);
      rings.push(...laid.filter((m) => m.x === x && m.y === y).map(({ reach }) => reach));
    }
    expect(rings.length).toBeGreaterThan(5);
    expect(Math.max(...rings)).toBeLessThanOrEqual(LAND.radius);
    expect(rings).toEqual([...rings].sort((a, b) => a - b));
    laid.length = 0;
    play(5);
    expect(laid.filter((m) => m.x === x && m.y === y)).toEqual([]);
  });

  it('shows no ring for a blow struck before this stage was there to see it', () => {
    const { world, marks, draw } = shown({ land: LAND });
    for (let i = 0; i < 40; i++) step(world, { ...NO_INPUT, moveX: 1, dash: i === 0 });
    expect(world.tally.dashLandings).toBe(1);
    const laid = noteMarks(marks);
    draw();
    draw();
    expect(laid).toEqual([]);
  });
});
