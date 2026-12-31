import { describe, expect, it } from 'vitest';
import { BossWatch } from '../../src/game/bossWatch';
import { healthOf } from '../../src/sim/enemies';
import { visit } from '../../src/sim/run';
import { step, type World } from '../../src/sim/world';
import { NO_INPUT } from '../../src/sim/player';
import { FRAME, game, newRun, tuning } from './cutsceneGame';
import { stand, startFight } from './runWorlds';

/** When a boss's entrance and its end play, and what they leave as it was (plan, Phase 11). */

/** A run in its first boss's room, as the boss comes. */
function atBoss(seed: number): World {
  const world = newRun(seed);
  visit(world, 0, 'boss');
  startFight(world);
  world.invulnerable = true;
  return world;
}

/** Destroys the boss in the room, and steps on until it falls. */
function fell(world: World): void {
  for (const enemy of world.enemies) enemy.harm = healthOf(enemy);
  for (let i = 0; i < 5 && !world.run!.fall; i++) step(world, NO_INPUT);
  expect(world.run!.fall).not.toBeNull();
}

describe('the watch for a boss', () => {
  it('tells of it once as it comes, and once as it falls, with its bodies', () => {
    const watch = new BossWatch();
    const world = newRun(3);
    expect(watch.look(world)).toBeNull();
    visit(world, 0, 'boss');
    expect(watch.look(world)).toBeNull();
    startFight(world);
    const bodies = [...world.enemies];
    const boss = bodies[0]!.def.id;
    expect(watch.look(world)).toEqual({ kind: 'entrance', boss, bodies });
    for (let i = 0; i < 30; i++) {
      step(world, NO_INPUT);
      expect(watch.look(world)).toBeNull();
    }
    fell(world);
    expect(watch.look(world)).toEqual({ kind: 'end', boss, bodies });
    expect(watch.look(world)).toBeNull();
  });

  it('tells of nothing that was there before a run was taken up', () => {
    const watch = new BossWatch();
    const world = atBoss(3);
    watch.look(world);
    expect(watch.look(world)).toBeNull();
  });
});

describe("a boss's entrance", () => {
  it('plays as it comes, holds the world, and is short once it has been seen', () => {
    const { cutscenes, log, frames } = game();
    log.seen = ['skid'];
    const world = atBoss(3);
    const boss = world.enemies[0]!.def.id;
    const before = JSON.stringify([world.tick, world.enemies[0]!.x, world.player]);
    frames(world, 1);
    expect(log.begun[0]).toMatchObject({ brief: false, scene: { kind: 'entrance', boss } });
    expect(log).toMatchObject({ held: true, met: [] });
    frames(world, 100);
    expect(log).toMatchObject({ held: false, ended: [false], met: [boss] });
    expect(JSON.stringify([world.tick, world.enemies[0]!.x, world.player])).toBe(before);

    const again = atBoss(3);
    frames(again, 1);
    expect(log.begun[1]).toMatchObject({ brief: true, scene: { boss } });
    expect(log.met).toEqual([boss]);
    expect(cutscenes.report().playing).toBe(log.begun[1]!.scene.id);
  });

  it('takes no press at first, as your hands are still in the fight', () => {
    const { cutscenes, log, frames } = game();
    const world = atBoss(3);
    frames(world, 2);
    const press = { ...FRAME, padPressed: true };
    cutscenes.skip();
    frames(world, 1);
    frames(world, 1, press);
    expect(log.held).toBe(true);
    frames(world, Math.ceil(tuning.scenes.deafMs / FRAME.ms));
    expect(log.held).toBe(true);
    frames(world, 1, press);
    expect(log).toMatchObject({ held: false, ended: [true] });
  });

  it('is not cut short by one slow frame and a press meant for the fight', () => {
    const { cutscenes, log, frames } = game();
    const world = atBoss(3);
    frames(world, 1);
    // As it takes to build a boss that has not been drawn before.
    frames(world, 1, { ...FRAME, ms: 900 });
    expect(cutscenes.skip()).toBe(false);
    frames(world, 1, { ...FRAME, padPressed: true });
    expect(log).toMatchObject({ held: true, ended: [] });
  });

  it('is whole again the next time if it was skipped before the name of it', () => {
    const { cutscenes, log, frames } = game();
    const skipAt = (share: number): void => {
      const world = atBoss(3);
      frames(world, 1);
      while (cutscenes.report().share < share) frames(world, 1);
      expect(cutscenes.skip()).toBe(true);
      frames(world, 1);
    };
    skipAt(tuning.scenes.deafMs / 1000 + 0.03);
    skipAt(0.7);
    skipAt(0.7);
    expect(log.ended).toEqual([true, true, true]);
    expect(log.begun.map(({ brief }) => brief)).toEqual([false, false, true]);
  });

  it('has named the boss once it has shown its name, and not if you skip it before', () => {
    const { cutscenes, frames } = game();
    const world = atBoss(3);
    frames(world, 2);
    expect(cutscenes.hasNamed).toBe(false);
    frames(world, 100);
    expect(cutscenes.hasNamed).toBe(true);
    visit(world, 0, 'fight');
    frames(world, 1);
    expect(cutscenes.hasNamed).toBe(false);
  });

  it('has named no one in a run that is taken up again', () => {
    const { cutscenes, frames } = game();
    frames(atBoss(3), 100);
    expect(cutscenes.hasNamed).toBe(true);
    cutscenes.resume(atBoss(3));
    expect(cutscenes.hasNamed).toBe(false);
  });

  it('is waited for in silence, which ends with it', () => {
    const { cutscenes, frames } = game();
    const world = newRun(3);
    cutscenes.resume(world);
    expect(cutscenes.isHushed(undefined)).toBe(false);
    expect(cutscenes.isHushed(world)).toBe(false);
    visit(world, 0, 'boss');
    frames(world, 1);
    expect(cutscenes.isHushed(world)).toBe(true);
    startFight(world);
    frames(world, 1);
    expect(cutscenes.isHushed(world)).toBe(true);
    frames(world, 100);
    expect(cutscenes.isHushed(world)).toBe(false);
  });

  it('is not with cutscenes off, and nor is the silence', () => {
    const { cutscenes, log, frames } = game();
    log.wanted = false;
    const world = newRun(3);
    visit(world, 0, 'boss');
    frames(world, 1);
    expect(cutscenes.isHushed(world)).toBe(false);
    startFight(world);
    frames(world, 5);
    fell(world);
    frames(world, 5);
    expect(log).toMatchObject({ begun: [], met: [], held: false });
    expect(cutscenes.hasNamed).toBe(false);
  });
});

describe("a boss's end", () => {
  it('plays as it falls, with its bodies, and leaves the fall as it was', () => {
    const { log, frames } = game();
    const world = atBoss(3);
    frames(world, 100);
    const bodies = [...world.enemies];
    fell(world);
    const { age } = world.run!.fall!;
    frames(world, 1);
    expect(log.begun[1]).toMatchObject({ scene: { kind: 'end' }, brief: false });
    expect(log.begun[1]!.fell).toEqual(bodies);
    expect(log.held).toBe(true);
    frames(world, 100);
    expect(log.held).toBe(false);
    expect(world.run!.fall!.age).toBe(age);
    frames(world, 100);
    expect(log.begun).toHaveLength(2);
  });

  it('is not once you are destroyed yourself and the run is over', () => {
    const { log, frames } = game();
    const world = atBoss(3);
    frames(world, 100);
    fell(world);
    world.run!.ended = 'lost';
    frames(world, 5);
    expect(log.begun).toHaveLength(1);
  });

  it('leaves a run on the same seed the same as one with no cutscenes', () => {
    const { frames } = game();
    const [shown, plain] = [atBoss(5), atBoss(5)];
    for (const world of [shown, plain]) {
      const watched = (): void => (world === shown ? frames(world, 70) : undefined);
      watched();
      for (let i = 0; i < 40; i++) step(world, NO_INPUT);
      fell(world);
      watched();
      for (let i = 0; i < 200; i++) step(world, NO_INPUT);
      stand(world, world.player.x, world.player.y);
    }
    const told = ({ tick, player, run, floor, rng }: World): string =>
      JSON.stringify([tick, player, run, floor, rng]);
    expect(told(shown)).toBe(told(plain));
  });
});
