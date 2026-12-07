import { describe, expect, it } from 'vitest';
import { dashCharge } from '../../src/sim/dash';
import { stepsIn } from '../../src/sim/time';
import {
  createPlayer,
  isInvulnerable,
  NO_INPUT,
  stepPlayer,
  type Player,
  type PlayerInput,
} from '../../src/sim/player';
import { STEPS_PER_SECOND } from '../../src/sim/time';
import { arena, move, run as runWith, tuned } from './playerRoom';

/** The handover's starting values: 140 px in 180 ms, 200 ms invulnerable, 900 ms cooldown. */
const start = tuned();
const { distance, durationMs, invulnMs, cooldownMs } = start.dash;
const walkStep = start.player.moveSpeed / STEPS_PER_SECOND;
const press = { ...NO_INPUT, dash: true };
/** Runs steps in the open test room with the starting values. */
const run = (player: Player, input: PlayerInput, steps: number) =>
  runWith(player, input, steps, arena(), start);

describe('stepsIn', () => {
  it('turns the starting times into steps exactly', () => {
    expect(stepsIn(durationMs)).toBeCloseTo(10.8);
    expect(stepsIn(invulnMs)).toBe(12);
    expect(stepsIn(cooldownMs)).toBe(54);
  });
});

describe('the dash', () => {
  it('covers its distance in its duration, then walks again', () => {
    const player = createPlayer({ x: 100, y: 150 });
    run(player, move(1, 0, true), 1);
    run(player, move(1, 0), 9);
    // 10.8 steps: ten whole steps of dash...
    expect(player.x).toBeCloseTo(100 + (10 * distance) / stepsIn(durationMs));
    // ...then a step that is 0.8 dash and 0.2 walking...
    run(player, move(1, 0), 1);
    expect(player.x).toBeCloseTo(100 + distance + 0.2 * walkStep);
    // ...then walking.
    run(player, move(1, 0), 1);
    expect(player.x).toBeCloseTo(100 + distance + 1.2 * walkStep);
    expect(player.y).toBe(150);
  });

  it('goes toward the aim when no movement key is held', () => {
    const player = createPlayer({ x: 200, y: 150 });
    stepPlayer(player, { ...press, aimAt: { x: 300, y: 50 } }, arena(), start);
    run(player, NO_INPUT, 10);
    expect(player.x).toBeCloseTo(200 + distance / Math.SQRT2);
    expect(player.y).toBeCloseTo(150 - distance / Math.SQRT2);
  });

  it('holds its direction while the movement keys change', () => {
    const player = createPlayer({ x: 100, y: 150 });
    run(player, move(1, 0, true), 1);
    run(player, move(0, 1), 9);
    expect(player.y).toBe(150);
    run(player, move(0, 1), 2);
    expect(player.y).toBeGreaterThan(150);
  });

  it('is stopped by a wall', () => {
    const player = run(createPlayer({ x: 340, y: 150 }), move(1, 0, true), 12);
    expect(player.x).toBe(380 - start.player.bodyRadius);
  });

  it('does not move at all with no distance or no duration, but still protects', () => {
    for (const dash of [{ distance: 0 }, { durationMs: 0 }]) {
      const settings = tuned({}, dash);
      const player = createPlayer({ x: 100, y: 150 });
      stepPlayer(player, press, arena(), settings);
      expect(player.x).toBe(100);
      expect(isInvulnerable(player, settings)).toBe(true);
    }
  });
});

describe('dash invulnerability', () => {
  /** Which of the first `steps` steps after a press were invulnerable. */
  function invulnerableSteps(settings = start, steps = 30): number[] {
    const player = createPlayer({ x: 200, y: 150 });
    const found: number[] = [];
    for (let i = 0; i < steps; i++) {
      stepPlayer(player, i === 0 ? press : NO_INPUT, arena(), settings);
      if (isInvulnerable(player, settings)) found.push(i);
    }
    return found;
  }
  const first = (count: number) => Array.from({ length: count }, (_, i) => i);

  it('covers the 200 ms from the start of the dash: the first 12 steps', () => {
    expect(invulnerableSteps()).toEqual(first(12));
  });

  it('follows its own length, not the dash length', () => {
    // 300 ms is 18 steps; 190 ms is 11.4, so a step that begins at 183 ms is still covered.
    expect(invulnerableSteps(tuned({}, { invulnMs: 300 }))).toEqual(first(18));
    expect(invulnerableSteps(tuned({}, { invulnMs: 190 }))).toEqual(first(12));
    expect(invulnerableSteps(tuned({}, { invulnMs: 0 }))).toEqual([]);
  });

  it('is not there before the first dash', () => {
    const player = run(createPlayer({ x: 200, y: 150 }), move(1, 0), 30);
    expect(isInvulnerable(player, start)).toBe(false);
  });
});

describe('the dash cooldown', () => {
  /** The steps on which a dash began, over `steps` steps of the given presses. */
  function dashStarts(pressed: (i: number) => boolean, settings = start, steps = 200): number[] {
    const player = createPlayer({ x: 200, y: 150 });
    const starts: number[] = [];
    for (let i = 0; i < steps; i++) {
      stepPlayer(player, { ...NO_INPUT, dash: pressed(i) }, arena([]), settings);
      if (player.dash.age === 0) starts.push(i);
      // Stay in the middle of the room, so walls never matter.
      player.x = 200;
      player.y = 150;
    }
    return starts;
  }

  it('counts from the start of one dash to the start of the next', () => {
    // Pressed every step: a dash begins every 54 steps (900 ms).
    expect(dashStarts(() => true)).toEqual([0, 54, 108, 162]);
  });

  it('keeps a press made up to 100 ms before the dash is ready', () => {
    // 100 ms is 6 steps: a press on step 48 waits for step 54.
    expect(dashStarts((i) => i === 0 || i === 48)).toEqual([0, 54]);
    expect(dashStarts((i) => i === 0 || i === 47)).toEqual([0]);
  });

  it('drops any early press when the buffer is 0', () => {
    const settings = tuned({}, { bufferMs: 0 });
    expect(dashStarts((i) => i === 0 || i === 53, settings)).toEqual([0]);
    expect(dashStarts((i) => i === 0 || i === 54, settings)).toEqual([0, 54]);
  });

  it('shows its charge: full before the first dash, empty after one, full when ready', () => {
    const player = createPlayer({ x: 200, y: 150 });
    expect(dashCharge(player.dash, start.dash)).toBe(1);
    stepPlayer(player, press, arena(), start);
    expect(dashCharge(player.dash, start.dash)).toBeCloseTo(1 / 54);
    run(player, NO_INPUT, 52);
    expect(dashCharge(player.dash, start.dash)).toBeLessThan(1);
    run(player, NO_INPUT, 1);
    expect(dashCharge(player.dash, start.dash)).toBe(1);
    // Full means a press now dashes in the next step.
    stepPlayer(player, press, arena(), start);
    expect(player.dash.age).toBe(0);
  });
});
