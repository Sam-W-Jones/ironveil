import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { Hints } from '../../src/game/hints';
import { DEFAULT_BINDINGS } from '../../src/input/bindings';
import { inputNames } from '../../src/input/names';
import { spawnBullet } from '../../src/sim/bulletStore';
import { makeWorld } from './worlds';

const { hints: look } = defaultTuning();
const names = inputNames('keys', DEFAULT_BINDINGS);
const MS = 1000 / 60;

function start(learnt: string[] = []) {
  const kept: string[][] = [];
  const world = makeWorld(1, 0);
  world.enemies.length = 0;
  const hints = new Hints(learnt, (all) => kept.push(all));
  return { world, kept, hints, next: (ms = MS) => hints.next(world, names, look, ms) };
}

describe('the hints', () => {
  it('begin with walking, and never say it again once you have', () => {
    const { world, kept, next } = start();
    expect(next()).toBe('WASD to walk');
    world.player.vx = 100;
    expect(next()).toBe('');
    expect(kept).toEqual([['move']]);
    world.player.vx = 0;
    expect(next()).toBe('');
  });

  it('speak of the dash when a bullet comes near, and stay a moment after it has passed', () => {
    const { world, next } = start(['move', 'fire']);
    expect(next()).toBe('');
    spawnBullet(world.enemyBullets, world.player.x + 60, world.player.y, 0, 10, 5);
    expect(next()).toMatch(/^Space to dash/);
    world.enemyBullets.count = 0;
    expect(next(look.lingerMs / 2)).toMatch(/dash/);
    expect(next(look.lingerMs)).toBe('');
    world.tally.dashes += 1;
    next();
    spawnBullet(world.enemyBullets, world.player.x + 60, world.player.y, 0, 10, 5);
    expect(next()).toBe('');
  });

  it('speak of the part on your back until you have used it, whichever it is', () => {
    for (const [back, used] of [
      ['pulse', 'pulses'],
      ['razor-fins', 'vents'],
      ['aegis-projector', 'aegisRaised'],
      ['stillness', 'stills'],
    ] as const) {
      const { world, next } = start(['move', 'fire', 'dash']);
      world.player.build.back = back;
      world.player.weapon.heat.value = 50;
      spawnBullet(world.enemyBullets, world.player.x + 60, world.player.y, 0, 10, 5);
      expect(next(), back).toBe('Q to use the part on your back');
      world.tally[used] += 1;
      expect(next(), back).toBe('');
    }
  });

  it('take no notice of a phantom', () => {
    const { world, next } = start(['move', 'fire']);
    spawnBullet(world.enemyBullets, world.player.x + 60, world.player.y, 0, 10, 5);
    world.enemyBullets.phantom[0] = 1;
    expect(next()).toBe('');
  });

  it('say nothing to someone who knows them all', () => {
    const { world, next } = start(['move', 'fire', 'dash', 'refit', 'ability']);
    spawnBullet(world.enemyBullets, world.player.x + 60, world.player.y, 0, 10, 5);
    expect(next()).toBe('');
  });

  it('name what you hold: the keys as you set them, or the controller', () => {
    expect(inputNames('keys', { ...DEFAULT_BINDINGS, dash: 'ShiftLeft' }).dash).toBe('Left Shift');
    expect(inputNames('keys', { ...DEFAULT_BINDINGS, up: 'Comma' }).walk).toBe(',ASD');
    expect(inputNames('keys', { ...DEFAULT_BINDINGS, up: 'PageUp' }).walk).toBe('Page Up, A, S, D');
    expect(inputNames('pad', DEFAULT_BINDINGS)).toMatchObject({ dash: 'A', interact: 'X' });
  });
});
