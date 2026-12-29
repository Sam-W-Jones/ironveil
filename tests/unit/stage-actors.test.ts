import { describe, expect, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import { MACHINE_IDS } from '../../src/data/modelIds';
import { Mech } from '../../src/models/mech';
import { SLOT_NAMES } from '../../src/sim/build';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { dropPart } from '../../src/sim/salvage';
import { STEPS_PER_SECOND, stepsIn } from '../../src/sim/time';
import { statsOf, step, type World } from '../../src/sim/world';
import { EnemyActors } from '../../src/stage/enemyActor';
import { FightMarks } from '../../src/stage/fightMarks';
import { spaceOf } from '../../src/stage/fightStage';
import { MechActor } from '../../src/stage/mechActor';
import type { Moment } from '../../src/stage/moment';
import { SalvageActors } from '../../src/stage/salvageActors';
import { MODEL_SLOT, wearOf } from '../../src/stage/wear';
import { makeWorld } from './worlds';

/** None of this needs a graphics card: only the renderer does, and it is not here. */

/** Steps a world and shows it to the actors, one frame to a step, as the stage does. */
function show(world: World) {
  const space = spaceOf(world.tuning.stage);
  const marks = new FightMarks(space);
  const mech = new MechActor();
  const enemies = new EnemyActors();
  const salvage = new SalvageActors();
  const draw = (alpha = 1): void => {
    const moment: Moment = {
      world,
      stats: statsOf(world),
      tuning: world.tuning,
      space,
      marks,
      alpha,
      time: world.tick / STEPS_PER_SECOND,
      dt: 1 / STEPS_PER_SECOND,
      mesh: { shadow: false, decals: false },
    };
    marks.begin(moment.dt, world.tuning.sparks);
    mech.draw(moment);
    enemies.draw(moment);
    salvage.draw(moment);
    marks.end();
  };
  /** Plays on, drawing each step `frames` times, as a screen faster than 60 Hz does. */
  const play = (steps: number, input: Partial<PlayerInput> = {}, frames = 1): void => {
    for (let i = 0; i < steps; i++) {
      step(world, { ...NO_INPUT, ...input });
      for (let f = 1; f <= frames; f++) draw(f / frames);
    }
  };
  return { mech, enemies, salvage, marks, draw, play };
}

describe('what a build looks like', () => {
  const content = loadBuiltInContent();

  it('takes every part from its data, and gives a headless mech its core’s head', () => {
    const start = content.builds.get('start')!.slots;
    expect(wearOf(start, content)).toEqual({
      body: { core: 'kestrel', legs: 'kestrel', head: 'kestrel' },
      left: { form: 'needle-carbine', mount: 'hand' },
      right: null,
      back: null,
    });
    const heavy = content.builds.get('heavy')!.slots;
    expect(wearOf(heavy, content)).toMatchObject({
      body: { core: 'condor', legs: 'kestrel', head: 'swift' },
      right: { form: 'flak-battery', mount: 'shoulder' },
      back: 'atlas-boosters',
    });
  });

  it('has a skin for each slot with a part, so each can go dark alone', () => {
    const { slots } = content.builds.get('heavy')!;
    const mech = new Mech(wearOf(slots, content), { decals: false });
    const skins = SLOT_NAMES.map((slot) => mech.skinOf(MODEL_SLOT[slot]));
    expect(skins).not.toContain(null);
    expect(new Set(skins).size).toBe(6);
  });

  it('raises an arm only for a weapon in its hand', () => {
    const { slots } = content.builds.get('heavy')!;
    const mech = new Mech(wearOf(slots, content), { decals: false });
    expect(mech.holds('left')).toBe(true);
    expect(mech.holds('right')).toBe(false);
  });
});

describe('the mech on the stage', () => {
  it('is drawn where the simulation has it, between its last two steps', () => {
    const world = makeWorld(1, 0);
    const stage = show(world);
    stage.play(20, { moveX: 1 });
    const { player } = world;
    expect(player.x).not.toBe(player.prevX);
    stage.draw(0.5);
    expect(stage.mech.report().x).toBeCloseTo((player.x + player.prevX) / 2, 9);
  });

  it('fades while a dash protects it, and is whole again after', () => {
    const world = makeWorld(1, 0);
    const stage = show(world);
    stage.play(1);
    expect(stage.mech.report().opacity).toBe(1);
    stage.play(1, { moveX: 1, dash: true });
    expect(stage.mech.report().opacity).toBe(world.tuning.mech.invulnerableAlpha);
    stage.play(60);
    expect(stage.mech.report().opacity).toBe(1);
  });

  it('draws an offline part dark, and only that one', () => {
    const world = makeWorld(1, 0);
    const stage = show(world);
    world.player.armour.offline.leftArm = true;
    stage.play(1);
    expect(stage.mech.report().dark).toEqual(['leftArm']);
  });

  it('wears a new part as soon as it is fitted', () => {
    const world = makeWorld(1, 0);
    const stage = show(world);
    stage.play(1);
    const before = stage.mech.root.children[0];
    world.player.build.rightArm = 'scattergun';
    stage.play(1);
    expect(stage.mech.root.children).toHaveLength(1);
    expect(stage.mech.root.children[0]).not.toBe(before);
  });
});

describe('an enemy on the stage', () => {
  it('stands in a ring that closes onto it as it warms up, and is gone when it acts', () => {
    const world = makeWorld(3, 1);
    const stage = show(world);
    while (world.enemies.length === 0) stage.play(1);
    const [first] = stage.enemies.report();
    const { radius } = world.enemies[0]!.def;
    expect(first!.ring).toBeGreaterThan(radius * 2);
    stage.play(stepsIn(world.tuning.enemies.warmupMs) - 2);
    const late = stage.enemies.report()[0]!.ring!;
    expect(late).toBeLessThan(radius * 1.3);
    expect(late).toBeGreaterThanOrEqual(radius);
    stage.play(3);
    expect(stage.enemies.report()[0]!.ring).toBeNull();
  });

  it('flashes when hit, and leaves a burst where it dies, for as long as the tuning says', () => {
    const world = makeWorld(3, 1);
    const stage = show(world);
    stage.play(200);
    const enemy = world.enemies[0]!;
    enemy.sinceHit = 0;
    stage.draw();
    expect(stage.enemies.report()[0]!.flash).toBeGreaterThan(0.5);
    enemy.harm = enemy.def.health;
    world.enemies.splice(0, 1);
    stage.draw();
    expect(stage.enemies.report()).toEqual([]);
    expect(stage.enemies.bursts()).toMatchObject([{ x: enemy.x, y: enemy.y }]);
    world.tuning.enemies.count = 0;
    stage.play(stepsIn(world.tuning.husk.deathMs) + 2);
    expect(stage.enemies.bursts()).toEqual([]);
  });

  it('throws one burst of sparks for each hit, however fast the screen', () => {
    const bursts = (frames: number): number => {
      const world = makeWorld(3, 1);
      const stage = show(world);
      stage.play(200);
      let thrown = 0;
      const { marks } = stage;
      const pass = marks.throw.bind(marks);
      marks.throw = (at, burst) => {
        thrown += 1;
        pass(at, burst);
      };
      const enemy = world.enemies[0]!;
      for (let hit = 0; hit < 10; hit++) {
        // The next step counts one on, to the moment of the hit.
        enemy.sinceHit = -1;
        stage.play(6, {}, frames);
      }
      return thrown;
    };
    expect(bursts(1)).toBe(10);
    expect(bursts(4)).toBe(10);
  });

  it('has a model for every name content may use, clear of the floor', () => {
    expect(MACHINE_IDS.length).toBeGreaterThan(0);
    for (const { model } of loadBuiltInContent().enemies.values()) {
      expect(MACHINE_IDS).toContain(model.machine);
      expect(model.tint).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});

describe('salvage on the stage', () => {
  it('shows each part on the floor, and none that has gone', () => {
    const world = makeWorld(1, 0);
    const stage = show(world);
    for (const id of world.content.parts.keys()) {
      dropPart(world.floor, id, { x: 300, y: 300 }, false, world.tuning.salvage);
    }
    stage.play(1);
    expect(stage.salvage.size).toBe(world.content.parts.size);
    world.floor.items.length = 1;
    stage.play(1);
    expect(stage.salvage.size).toBe(1);
    expect(stage.salvage.root.children).toHaveLength(1);
  });
});
