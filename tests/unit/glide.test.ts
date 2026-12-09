import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { budgetOf } from '../../src/sim/budget';
import { fittedParts, mechStats } from '../../src/sim/build';
import { steerVelocity, type GlideSettings, type Velocity } from '../../src/sim/glide';
import { arena, move, run, spawn, START_BUILD, tuned } from './playerRoom';

/** 240 px/s, full speed in 500 ms (30 steps), a stop in 250 ms (15 steps). */
const glide: GlideSettings = { speedUpMs: 500, slowDownMs: 250 };
const gliding = tuned({ moveSpeed: 240, bodyRadius: 10, glide });
const walking = tuned({ moveSpeed: 240, bodyRadius: 10 });

/** Steers a velocity for n steps with the same keys held. */
function steer(
  v: Velocity,
  moveX: number,
  moveY: number,
  n: number,
  g: GlideSettings | null = glide,
) {
  for (let k = 0; k < n; k++) steerVelocity(v, moveX, moveY, 240, g);
  return v;
}

describe('gliding', () => {
  it('speeds up evenly to full speed over speedUpMs', () => {
    const v = { vx: 0, vy: 0 };
    expect(steer(v, 1, 0, 1).vx).toBe(8);
    expect(steer(v, 1, 0, 14).vx).toBe(120);
    expect(steer(v, 1, 0, 15).vx).toBe(240);
    expect(steer(v, 1, 0, 10).vx).toBe(240);
  });

  it('slows down evenly to a stop over slowDownMs once no key is held', () => {
    const v = { vx: 240, vy: 0 };
    expect(steer(v, 0, 0, 7).vx).toBe(128);
    expect(steer(v, 0, 0, 8).vx).toBe(0);
    expect(steer(v, 0, 0, 5)).toEqual({ vx: 0, vy: 0 });
  });

  it('turns round through a standstill, at the speeding-up rate', () => {
    const v = { vx: 240, vy: 0 };
    expect(steer(v, -1, 0, 30).vx).toBe(0);
    expect(steer(v, -1, 0, 30).vx).toBe(-240);
  });

  it('never goes faster than full speed on a diagonal', () => {
    const d = Math.SQRT1_2;
    const v = steer({ vx: 0, vy: 0 }, d, d, 60);
    expect(Math.hypot(v.vx, v.vy)).toBeCloseTo(240, 9);
  });

  it('changes at once without a glide, or with times of 0', () => {
    expect(steer({ vx: 0, vy: 0 }, 1, 0, 1, null).vx).toBe(240);
    expect(steer({ vx: 240, vy: 0 }, 0, 0, 1, null).vx).toBe(0);
    expect(steer({ vx: 0, vy: 0 }, 0, 1, 1, { speedUpMs: 0, slowDownMs: 0 }).vy).toBe(240);
  });

  it('carries the mech half as far as walking while it speeds up, and on after the keys let go', () => {
    const glider = run(spawn({ x: 60, y: 150 }), move(1, 0), 30, arena(), gliding);
    const walker = run(spawn({ x: 60, y: 150 }), move(1, 0), 30, arena(), walking);
    // 8 px/s more each step: (8 + 16 + ... + 240) / 60 is 62 px.
    expect(glider.x).toBeCloseTo(122, 9);
    expect(walker.x).toBeCloseTo(180, 9);
    // Letting go: (224 + 208 + ... + 0) / 60 is 28 px more.
    run(glider, move(0, 0), 15, arena(), gliding);
    expect(glider.x).toBeCloseTo(150, 9);
    expect(glider.vx).toBe(0);
    run(walker, move(0, 0), 1, arena(), walking);
    expect(walker.x).toBeCloseTo(180, 9);
  });

  it('stops pressing on into a wall it has hit, so it can leave at once', () => {
    // The right wall stops the centre at 370.
    const mech = run(spawn({ x: 300, y: 150 }), move(1, 0), 60, arena(), gliding);
    expect(mech.x).toBeCloseTo(370, 9);
    expect(mech.vx).toBe(0);
    // Pulling away speeds up from a standstill, not from 240 px/s into the wall.
    run(mech, move(-1, 0), 30, arena(), gliding);
    expect(mech.x).toBeCloseTo(308, 9);
  });

  it('comes out of a dash gliding in its direction at walking speed', () => {
    const dash = { distance: 120, durationMs: 200 };
    const glider = spawn({ x: 60, y: 150 });
    const walker = spawn({ x: 60, y: 150 });
    const g = tuned({ moveSpeed: 240, bodyRadius: 10, glide }, dash);
    const w = tuned({ moveSpeed: 240, bodyRadius: 10 }, dash);
    run(glider, move(1, 0, true), 1, arena(), g);
    run(walker, move(1, 0, true), 1, arena(), w);
    // 12 steps of dash, then 15 of gliding to a stop.
    run(glider, move(0, 0), 40, arena(), g);
    run(walker, move(0, 0), 40, arena(), w);
    expect(walker.x).toBeCloseTo(180, 9);
    expect(glider.x).toBeCloseTo(208, 9);
  });
});

describe('the new core and legs', () => {
  const content = loadBuiltInContent();
  const build = { ...START_BUILD, core: 'overclocked-core', legs: 'hover-legs' };
  const stats = mechStats(build, content, defaultTuning());

  it('gives the overclocked core two pips, more heat capacity and a large standing heat', () => {
    expect(stats.armour.pips).toBe(2);
    expect(stats.heat.capacity).toBe(150);
    expect(stats.heat.floor).toBe(34);
    expect(stats.budget.powerSupply).toBe(16);
  });

  it('makes the hover legs glide, with a long dash and a longer cooldown', () => {
    const biped = mechStats(START_BUILD, content, defaultTuning());
    expect(stats.player.glide).toEqual({ speedUpMs: 300, slowDownMs: 450 });
    expect(stats.dash.distance).toBeGreaterThan(biped.dash.distance);
    expect(stats.dash.cooldownMs).toBeGreaterThan(biped.dash.cooldownMs);
  });

  it('lets the hover legs carry less than the biped legs', () => {
    const carry = (legs: string) =>
      budgetOf(fittedParts({ ...START_BUILD, legs }, content.parts)).carry;
    expect(carry('hover-legs')).toBeLessThan(carry('biped-legs'));
  });
});
