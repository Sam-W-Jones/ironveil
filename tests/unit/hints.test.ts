import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { Hints } from '../../src/game/hints';
import { DEFAULT_BINDINGS } from '../../src/input/bindings';
import { inputNames } from '../../src/input/names';
import { spawnBullet } from '../../src/sim/bulletStore';
import { actionFor } from '../../src/sim/interact';
import { createEnemy } from '../../src/sim/enemies';
import { dropPart } from '../../src/sim/salvage';
import { goTo, makeRun, roomOf, stand, startFight, win } from './runWorlds';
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

  it('say of the dash only what the legs fitted make true', () => {
    const { world, next } = start(['move', 'fire']);
    spawnBullet(world.enemyBullets, world.player.x + 60, world.player.y, 0, 10, 5);
    expect(next()).toBe('Space to dash. Nothing can hit you while you dash');
    // Quad legs shield a moment of the dash, and one that is safe for only part of it says so.
    world.player.build.legs = 'quad-legs';
    expect(next()).toBe('Space to dash. Only the start of the dash is safe');
    // Legs that give no cover at all say that.
    const quad = world.content.parts.get('quad-legs')!;
    if (quad.slot === 'legs') quad.dash.invulnMs = 0;
    expect(next()).toBe('Space to dash. Bullets can still hit you during this dash');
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

  it('give the aim of a run in its first room, until you have cleared a room', () => {
    const { world, run } = makeRun(3);
    const hints = new Hints(
      ['move', 'fire', 'dash', 'refit', 'ability', 'offline', 'lift'],
      () => {},
    );
    const next = () => hints.next(world, names, look, MS);
    expect(next()).toBe('Clear a room to open its doors. The boss is at the far end');
    goTo(world, roomOf(run, 'fight')!);
    // It lingers a moment once the first room is left, then goes: it was never learnt.
    expect(next(), 'still up').not.toBe('');
    hints.next(world, names, look, look.lingerMs);
    expect(next()).toBe('');
    win(world);
    expect(next()).toBe('');
    expect(world.run!.stats.roomsCleared).toBe(1);
  });

  it('say that a part is offline until you have used a bench', () => {
    const { world, kept, next } = start(['move', 'fire', 'dash', 'refit', 'ability']);
    expect(next()).toBe('');
    world.player.armour.offline.leftArm = true;
    expect(next()).toBe('A part is offline. A salvage bay can repair it');
    // An empty slot cannot be offline in any way that matters.
    world.player.armour.offline.leftArm = false;
    world.player.build.head = null;
    world.player.armour.offline.head = true;
    next(look.lingerMs);
    expect(next()).toBe('');
    world.player.armour.offline.leftArm = true;
    next();
    world.tally.repairs += 1;
    expect(next()).toBe('');
    expect(kept.at(-1)).toContain('offline');
  });

  it('speak of the lift only near it, and name its end in the last sector', () => {
    const { world, run } = makeRun(2);
    const hints = new Hints(
      ['move', 'fire', 'dash', 'refit', 'ability', 'offline', 'aim'],
      () => {},
    );
    const next = () => hints.next(world, names, look, MS);
    goTo(world, roomOf(run, 'boss')!);
    startFight(world);
    expect(next()).toBe('');
    win(world);
    expect(run.lift).not.toBeNull();
    stand(world, run.lift!.x + look.liftNear * 2, run.lift!.y);
    expect(next()).toBe('');
    stand(world, run.lift!.x + look.liftNear / 2, run.lift!.y);
    expect(next()).toBe('The lift goes down to the next sector');
    run.sector = world.content.sectors.length - 1;
    hints.next(world, names, look, look.lingerMs);
    expect(next()).toBe('The lift ends the run');
  });

  it('keep the refit line from the lift, even one that is showing, where a part lies by it', () => {
    const { world, run } = makeRun(2);
    const hints = new Hints(
      ['move', 'fire', 'dash', 'ability', 'offline', 'aim', 'lift'],
      () => {},
    );
    goTo(world, roomOf(run, 'boss')!);
    win(world);
    world.floor.items.length = 0;
    const { lift } = run;
    // Away from the lift, a part at your feet is the thing to fit.
    stand(world, lift!.x + look.liftNear * 3, lift!.y);
    dropPart(world.floor, 'sprint-legs', world.player, false, world.tuning.salvage);
    expect(hints.next(world, names, look, MS)).toBe('You can fit this part to your mech');
    // At the lift, with a part lying nearer than it, the line goes at once.
    world.floor.items.length = 0;
    stand(world, lift!.x + 10, lift!.y);
    dropPart(world.floor, 'sprint-legs', world.player, false, world.tuning.salvage);
    expect(actionFor(world)).toBe('refit');
    expect(hints.next(world, names, look, MS)).toBe('');
  });

  it('are not held up by one whose thing never comes', () => {
    // Nothing offline and no lift: the other lines go on as ever.
    const { world, next } = start(['move']);
    world.enemies.push(
      createEnemy(99, world.content.enemies.get('husk')!, { x: 50, y: 50 }, 0, world.rng),
    );
    expect(next()).toMatch(/to fire$/);
  });
});
