import { describe, expect, it } from 'vitest';
import { createPlayer, NO_INPUT, stepPlayer } from '../../src/sim/player';
import { arena, move, perStep, run, settings } from './playerRoom';

describe('movement', () => {
  it('moves at full speed from the first step, and stops at once', () => {
    const player = createPlayer({ x: 100, y: 100 });
    run(player, move(1, 0), 1);
    expect(player.x).toBeCloseTo(100 + perStep);
    run(player, NO_INPUT, 1);
    expect(player.x).toBeCloseTo(100 + perStep);
  });

  it('is no faster on a diagonal', () => {
    const player = run(createPlayer({ x: 100, y: 100 }), move(1, 1), 10);
    expect(Math.hypot(player.x - 100, player.y - 100)).toBeCloseTo(10 * perStep);
    expect(player.x - 100).toBeCloseTo(player.y - 100);
  });

  it('keeps a slower analogue direction as it is', () => {
    const player = run(createPlayer({ x: 100, y: 100 }), move(0.5, 0), 1);
    expect(player.x).toBeCloseTo(100 + perStep / 2);
  });

  it('remembers where the last step started, for blending', () => {
    const player = run(createPlayer({ x: 100, y: 100 }), move(0, 1), 3);
    expect(player.prevY).toBeCloseTo(100 + 2 * perStep);
    expect(player.y).toBeCloseTo(100 + 3 * perStep);
  });
});

describe('walls', () => {
  it('stop the body at its radius from the wall', () => {
    const player = run(createPlayer({ x: 100, y: 100 }), move(1, 0), 200);
    expect(player.x).toBe(400 - 20 - settings.player.bodyRadius);
  });

  it('let a diagonal slide along them', () => {
    const player = run(createPlayer({ x: 360, y: 100 }), move(1, 1), 10);
    expect(player.x).toBe(370);
    expect(player.y).toBeCloseTo(100 + (10 * perStep) / Math.SQRT2);
  });

  it('pull the body back inside a room made smaller around it', () => {
    const player = createPlayer({ x: 360, y: 100 });
    const smaller = arena();
    smaller.floor.w = 200;
    run(player, NO_INPUT, 1, smaller);
    expect(player.x).toBe(20 + 200 - settings.player.bodyRadius);
  });
});

describe('aim', () => {
  it('points up the screen at the start', () => {
    expect(createPlayer({ x: 0, y: 0 }).aim).toBeCloseTo(-Math.PI / 2);
  });

  it('points at the aim point', () => {
    const player = createPlayer({ x: 100, y: 100 });
    stepPlayer(player, { ...NO_INPUT, aimAt: { x: 100, y: 200 } }, arena(), settings);
    expect(player.aim).toBeCloseTo(Math.PI / 2);
    stepPlayer(player, { ...NO_INPUT, aimAt: { x: 0, y: 100 } }, arena(), settings);
    expect(player.aim).toBeCloseTo(Math.PI);
  });

  it('keeps its direction with no aim point, or one at the mech itself', () => {
    const player = createPlayer({ x: 100, y: 100 });
    stepPlayer(player, { ...NO_INPUT, aimAt: { x: 200, y: 100 } }, arena(), settings);
    stepPlayer(player, NO_INPUT, arena(), settings);
    expect(player.aim).toBe(0);
    stepPlayer(player, { ...NO_INPUT, aimAt: { x: 100, y: 100 } }, arena(), settings);
    expect(player.aim).toBe(0);
  });

  it('keeps its direction when the aim point is not a number', () => {
    const player = createPlayer({ x: 100, y: 100 });
    stepPlayer(player, { ...NO_INPUT, aimAt: { x: Number.NaN, y: 100 } }, arena(), settings);
    expect(player.aim).toBeCloseTo(-Math.PI / 2);
  });
});
