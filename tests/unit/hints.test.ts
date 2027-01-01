import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { Hints } from '../../src/game/hints';
import { wordMs } from '../../src/ui/wordsRule';
import { DEFAULT_BINDINGS } from '../../src/input/bindings';
import { inputNames } from '../../src/input/names';
import { spawnBullet } from '../../src/sim/bulletStore';
import { actionFor } from '../../src/sim/interact';
import { createEnemy } from '../../src/sim/enemies';
import { dropPart } from '../../src/sim/salvage';
import { goTo, makeRun, press, roomOf, stand, startFight, win } from './runWorlds';
import { makeWorld } from './worlds';

const { hints: look } = defaultTuning();
const names = inputNames('keys', DEFAULT_BINDINGS);
const MS = 1000 / 60;
/** Past the time any line needs to be read, and its linger after. */
const GONE = look.lingerMs + 6000;

function start(learnt: string[] = []) {
  const kept: string[][] = [];
  const world = makeWorld(1, 0);
  world.enemies.length = 0;
  const hints = new Hints(learnt, (all) => kept.push(all), defaultTuning().words);
  return {
    world,
    kept,
    hints,
    next: (ms = MS) => {
      world.tick += 1;
      return hints.next(world, names, look, ms);
    },
  };
}

describe('the hints', () => {
  it('begin with walking, and never say it again once you have', () => {
    const { world, kept, next } = start();
    expect(next()).toBe('WASD to walk');
    world.player.vx = 100;
    // Done at once, it is still up for as long as it takes to read, and no longer.
    expect(next()).toBe('WASD to walk');
    expect(kept).toEqual([['move']]);
    world.player.vx = 0;
    expect(next(1000)).toBe('WASD to walk');
    expect(next(GONE)).toBe('');
    expect(next()).toBe('');
  });

  it('speak of the dash when a bullet comes near, and stay a moment after it has passed', () => {
    const { world, next } = start(['move', 'fire']);
    expect(next()).toBe('');
    spawnBullet(world.enemyBullets, world.player.x + 60, world.player.y, 0, 10, 5);
    expect(next()).toMatch(/^Space to dash/);
    world.enemyBullets.count = 0;
    expect(next(look.lingerMs / 2)).toMatch(/dash/);
    expect(next(GONE)).toBe('');
    world.tally.dashes += 1;
    next();
    spawnBullet(world.enemyBullets, world.player.x + 60, world.player.y, 0, 10, 5);
    expect(next()).toBe('');
  });

  it('stay up for as long as it takes to read them, whatever stops mattering sooner', () => {
    const { world, next } = start(['move', 'fire']);
    spawnBullet(world.enemyBullets, world.player.x + 60, world.player.y, 0, 10, 5);
    const line = next();
    const need = wordMs(line, defaultTuning().words);
    expect(need).toBeGreaterThanOrEqual(2400);
    world.enemyBullets.count = 0;
    // Gone from the bullet's reach and past the linger, but not yet read.
    expect(next(need - look.lingerMs - 100)).toBe(line);
    expect(next(look.lingerMs)).toBe(line);
    expect(next(GONE)).toBe('');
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
      next(GONE);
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
      ['move', 'fire', 'dash', 'refit', 'ability', 'offline', 'lift', 'signs'],
      () => {},
      defaultTuning().words,
    );
    const next = () => {
      world.tick += 1;
      return hints.next(world, names, look, MS);
    };
    expect(next()).toBe('Clear a room to open its doors. The boss is at the far end');
    goTo(world, roomOf(run, 'fight')!);
    // It lingers a moment once the first room is left, then goes: it was never learnt.
    expect(next(), 'still up').not.toBe('');
    world.tick += 1;
    hints.next(world, names, look, GONE);
    expect(next()).toBe('');
    win(world);
    expect(next()).toBe('');
    expect(world.run!.stats.roomsCleared).toBe(1);
  });

  it('say that a part is offline until you have used a bench', () => {
    const { world, kept, next } = start(['move', 'fire', 'dash', 'refit', 'ability']);
    expect(next()).toBe('');
    world.player.armour.offline.leftArm = true;
    expect(next()).toBe('A part is offline. A repair prize or a salvage bay can mend it');
    // An empty slot cannot be offline in any way that matters.
    world.player.armour.offline.leftArm = false;
    world.player.build.head = null;
    world.player.armour.offline.head = true;
    next(GONE);
    expect(next()).toBe('');
    world.player.armour.offline.leftArm = true;
    next();
    world.tally.repairs += 1;
    next(GONE);
    expect(next()).toBe('');
    expect(kept.at(-1)).toContain('offline');
  });

  it('speak of the lift only near it, and name its end in the last sector', () => {
    const { world, run } = makeRun(2);
    const hints = new Hints(
      ['move', 'fire', 'dash', 'refit', 'ability', 'offline', 'aim'],
      () => {},
      defaultTuning().words,
    );
    const next = () => {
      world.tick += 1;
      return hints.next(world, names, look, MS);
    };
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
    world.tick += 1;
    hints.next(world, names, look, GONE);
    expect(next()).toBe('The lift ends the run');
  });

  it('keep the refit line from the lift, even one that is showing, where a part lies by it', () => {
    const { world, run } = makeRun(2);
    const hints = new Hints(
      ['move', 'fire', 'dash', 'ability', 'offline', 'aim', 'lift'],
      () => {},
      defaultTuning().words,
    );
    goTo(world, roomOf(run, 'boss')!);
    win(world);
    world.floor.items.length = 0;
    const { lift } = run;
    // Away from the lift, a part at your feet is the thing to fit.
    stand(world, lift!.x + look.liftNear * 3, lift!.y);
    dropPart(world.floor, 'sprint-legs', world.player, false, world.tuning.salvage);
    expect(hints.next(world, names, look, MS)).toBe(
      'A part on the floor can be fitted to your mech',
    );
    // At the lift, with a part lying nearer than it, the line goes at once.
    world.floor.items.length = 0;
    stand(world, lift!.x + 10, lift!.y);
    dropPart(world.floor, 'sprint-legs', world.player, false, world.tuning.salvage);
    expect(actionFor(world)).toBe('refit');
    expect(hints.next(world, names, look, MS)).toBe('');
  });

  /** A run whose every fight pays an arm, standing in its first room with the signs up. */
  function atFirstDoors(learnt: string[] = ['move']) {
    const { world, run } = makeRun(3);
    const rooms = run.map.rooms.map((room) =>
      room.kind === 'fight' ? { ...room, prize: 'arms' as const } : room,
    );
    run.map = { ...run.map, rooms };
    const kept: string[][] = [];
    const hints = new Hints(learnt, (all) => kept.push(all), defaultTuning().words);
    const next = (ms = MS) => {
      press(world);
      return hints.next(world, names, look, ms);
    };
    return { world, run, kept, hints, next };
  }
  const SIGNS = 'The sign at each door shows what its fight pays';
  /** How long it has to be up before it has been told. */
  const SIGNS_MS = Math.max(look.tellMs, wordMs(SIGNS, defaultTuning().words));

  it('say what the signs are at the first open doors, before the aim of a run, once', () => {
    const { world, run, kept, hints, next } = atFirstDoors([]);
    next();
    expect(next()).toBe('WASD to walk');
    world.player.vx = 100;
    hints.next(world, names, look, MS);
    next(GONE);
    expect(next()).toBe(SIGNS);
    expect(next(SIGNS_MS / 2)).toBe(SIGNS);
    expect(next(SIGNS_MS / 2)).toMatch(/^Clear a room/);
    expect(kept.at(-1)).toContain('signs');
    goTo(world, roomOf(run, 'fight')!);
    win(world);
    for (let i = 0; i < 60; i++) expect(next()).not.toBe(SIGNS);
  });

  it('keep the line of the signs for the next open doors, if you left too soon to read it', () => {
    const { world, run, kept, next } = atFirstDoors();
    next();
    expect(next(SIGNS_MS / 2)).toBe(SIGNS);
    // One with another fight beyond it, so that its doors have a prize to show.
    const { rooms } = run.map;
    const on = rooms.find(
      ({ kind, doors }) =>
        kind === 'fight' && Object.values(doors).some((id) => rooms[id].kind === 'fight'),
    );
    goTo(world, on!.id);
    // No signs show before a fight, so it goes at once.
    expect(next()).not.toBe(SIGNS);
    win(world);
    // A part within reach would have its own hint first.
    world.floor.items.length = 0;
    next();
    expect(kept.flat()).not.toContain('signs');
    expect(next()).toBe(SIGNS);
    next(SIGNS_MS / 2);
    expect(kept.at(-1)).toContain('signs');
  });

  it('do not count the time a menu holds the game, when you cannot read them', () => {
    const { world, hints, next } = atFirstDoors();
    next();
    expect(next()).toBe(SIGNS);
    for (let i = 0; i < 5; i++) hints.next(world, names, look, look.tellMs);
    expect(next()).toBe(SIGNS);
  });

  it('say what a near miss does the first time there is one, by whether there is a part to speed up', () => {
    for (const [back, line] of [
      ['pulse', 'A near miss cools your arms and speeds up your back part'],
      [null, 'A near miss cools your arms'],
    ] as const) {
      const { world, kept, next } = start(['move', 'fire', 'dash', 'ability']);
      world.player.build.back = back;
      expect(next()).toBe('');
      world.grazes.push({ x: 0, y: 0, age: 0 });
      expect(next()).toBe(line);
      // It outlasts the spark, for long enough to read.
      world.grazes.length = 0;
      const told = Math.max(look.tellMs, wordMs(line, defaultTuning().words));
      world.tick += 1;
      expect(next(told * 0.9)).toBe(line);
      world.tick += 1;
      next(told * 0.1);
      expect(kept.at(-1)).toContain('graze');
      world.grazes.push({ x: 0, y: 0, age: 0 });
      expect(next()).toBe('');
    }
  });

  it('say what guard is, the first time there is some', () => {
    const { world, kept, next } = start(['move', 'fire', 'dash', 'ability']);
    expect(next()).toBe('');
    world.player.guard.segments = 1;
    expect(next()).toBe('Melee hits build guard. One segment takes one hit');
    world.tick += 1;
    next(look.tellMs);
    expect(kept.at(-1)).toContain('guard');
    expect(next()).toBe('');
  });

  it('speak of all your back parts when Q uses more than one, wherever they are', () => {
    for (const [parts, line] of [
      [{ back: 'pulse' }, 'Q to use the part on your back'],
      [{ back: 'pulse', head: 'aegis-projector' }, 'Q to use all your back parts'],
      // The jets do nothing with Q.
      [{ back: 'pulse', head: 'vector-jets' }, 'Q to use the part on your back'],
    ] as const) {
      const { world, next } = start(['move', 'fire', 'dash', 'graze']);
      Object.assign(world.player.build, { core: 'unison-frame', head: null, ...parts });
      spawnBullet(world.enemyBullets, world.player.x + 60, world.player.y, 0, 10, 5);
      expect(next()).toBe(line);
    }
  });

  it('leave the one about Q once jets have lifted you with it', () => {
    const { world, kept, next } = start(['move', 'fire', 'dash']);
    world.player.build.back = 'vector-jets^updraft';
    spawnBullet(world.enemyBullets, world.player.x + 60, world.player.y, 0, 10, 5);
    expect(next()).toMatch(/^Q to use/);
    press(world, { ability: true });
    next();
    expect(kept.at(-1)).toContain('ability');
  });

  it('leave a line that only tells you something for one that asks something of you', () => {
    const { world, next } = start(['move', 'fire']);
    world.grazes.push({ x: 0, y: 0, age: 0 });
    expect(next()).toMatch(/^A near miss/);
    spawnBullet(world.enemyBullets, world.player.x + 60, world.player.y, 0, 10, 5);
    next(GONE);
    expect(next()).toMatch(/to dash/);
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
