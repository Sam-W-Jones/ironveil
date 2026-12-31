import { Mesh, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import { MACHINE_IDS } from '../../src/data/modelIds';
import { machineOf } from '../../src/models/machines';
import { Mech } from '../../src/models/mech';
import { SLOT_NAMES } from '../../src/sim/build';
import { dropPart, placeOffer } from '../../src/sim/salvage';
import { stepsIn } from '../../src/sim/time';
import { looseOf } from '../../src/stage/salvageActors';
import { MODEL_SLOT, wearOf } from '../../src/stage/wear';
import { show } from './stages';
import { makeWorld } from './worlds';

describe('what a build looks like', () => {
  const content = loadBuiltInContent();

  it('takes every part from its data, and gives a headless mech its core’s head', () => {
    const start = content.builds.get('start')!.slots;
    expect(wearOf(start, content)).toEqual({
      body: { core: 'kestrel', legs: 'kestrel', head: 'kestrel', jets: 'bell' },
      left: { form: 'needle-carbine', mount: 'hand' },
      right: null,
      back: null,
      veiled: [],
    });
    const heavy = content.builds.get('heavy')!.slots;
    expect(wearOf(heavy, content)).toMatchObject({
      // Six legs are measured from the Kestrel's waist, as all that are not a pair.
      body: { core: 'condor', legs: 'kestrel', head: 'swift', under: 'six' },
      right: { form: 'flak-battery', mount: 'shoulder' },
      back: 'sensor-mast',
    });
  });

  it('has the Veil’s finish on just the parts it has touched, worn or on the floor', () => {
    const slots = {
      ...content.builds.get('start')!.slots,
      legs: 'slip-legs',
      head: 'second-sight',
    };
    expect(wearOf(slots, content).veiled).toEqual(['legs', 'head']);
    for (const part of content.parts.values()) {
      expect(looseOf(part).veiled, part.id).toBe(part.tier === 'veil');
    }
  });

  it('flies on thrusters on every pair of legs, and stands on the rest', () => {
    const { content, player } = makeWorld(1, 0);
    const carried = [...content.parts.values()].flatMap((part) => {
      if (part.slot !== 'legs' || part.base) return [];
      const { jets, under } = wearOf({ ...player.build, legs: part.id }, content).body;
      return [[part.id, jets ?? under]];
    });
    expect(Object.fromEntries(carried)).toEqual({
      'biped-legs': 'bell',
      'hover-legs': 'skirt',
      'sprint-legs': 'needle',
      'slip-legs': 'slip',
      'quad-legs': 'quad',
      'siege-legs': 'six',
      'crawler-legs': 'tracks',
      // The strange ones wear their strangeness over legs of a kind there was.
      'fold-legs': 'bell',
      weightless: 'skirt',
    });
  });

  it('stands on four legs for the quad’s, whose skin is the legs’ own', () => {
    const slots = { ...content.builds.get('start')!.slots, legs: 'quad-legs' };
    const wear = wearOf(slots, content);
    expect(wear.body).toMatchObject({ legs: 'kestrel', under: 'quad' });
    const mech = new Mech(wear, { decals: false });
    expect(mech.skinOf('legs')).not.toBe(mech.rig.skins.legs);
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

  it('leaves nothing of the last run’s dead standing in the next', () => {
    const world = makeWorld(3, 1);
    const stage = show(world);
    stage.play(200);
    const enemy = world.enemies[0]!;
    enemy.harm = enemy.def.health;
    world.enemies.splice(0, 1);
    stage.draw();
    expect(stage.enemies.bursts()).toHaveLength(1);
    // The new run's clock starts again from nothing.
    stage.draw(1, makeWorld(4, 0));
    expect(stage.enemies.bursts()).toHaveLength(0);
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
    const content = loadBuiltInContent();
    for (const { model } of content.enemies.values()) {
      // A machine of its own, or a mech in one of the game's builds.
      if ('mech' in model) expect([...content.builds.keys()]).toContain(model.mech);
      else expect(MACHINE_IDS).toContain(machineOf(model));
      expect(model.tint).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});

describe('shadows', () => {
  it('come and go on everything as the quality changes', () => {
    const world = makeWorld(3, 1);
    world.player.build.back = 'pulse';
    dropPart(world.floor, 'scattergun', world.player, false, world.tuning.salvage);
    const stage = show(world);
    stage.play(200);
    const casts = (root: Object3D): boolean[] => {
      const all: boolean[] = [];
      root.traverse((it) => it instanceof Mesh && all.push(it.castShadow && it.receiveShadow));
      return all;
    };
    const roots = [stage.mech.root, stage.enemies.root, stage.salvage.root];
    for (const shadow of [false, true, false]) {
      stage.draw(1, world, shadow);
      for (const root of roots) {
        const all = casts(root);
        expect(all.length).toBeGreaterThan(0);
        expect(new Set(all)).toEqual(new Set([shadow]));
      }
      expect(stage.enemies.report()).toHaveLength(world.enemies.length);
    }
  });
});

describe('salvage on the stage', () => {
  it('lays an offer on the floor like any part, but where the room has stands for it', () => {
    const seen = (offer: boolean, stands: boolean): { height: number; scale: number } => {
      const world = makeWorld(1, 0);
      const bench = { x: 100, y: 100, w: 40, h: 40 };
      const spot = { x: 300, y: 300 };
      if (stands) world.room = { ...world.room, bay: { bench, stands: [spot, spot, spot] } };
      if (offer) placeOffer(world.floor, 'scattergun', spot);
      else dropPart(world.floor, 'scattergun', spot, false, world.tuning.salvage);
      const stage = show(world);
      stage.draw();
      const [part] = stage.salvage.root.children;
      return { height: part!.position.y, scale: part!.scale.x };
    };
    const loose = seen(false, false);
    const inElite = seen(true, false);
    const onStand = seen(true, true);
    expect(inElite.scale).toBeCloseTo(loose.scale, 9);
    // It is half awake, so it hovers a little over where a loose part lies, and no more.
    expect(inElite.height - loose.height).toBeLessThan(12);
    expect(onStand.height).toBeGreaterThan(inElite.height + 5);
    expect(onStand.scale).toBeLessThan(inElite.scale);
  });

  it('shows each part on the floor, and none that has gone', () => {
    const world = makeWorld(1, 0);
    const stage = show(world);
    // Every part at once is more than the floor holds.
    world.tuning.salvage.maxOnFloor = world.content.parts.size;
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

  it('shows another run’s part under the same id as that part', () => {
    const [one, two] = [makeWorld(1, 0), makeWorld(2, 0)];
    dropPart(one.floor, 'scattergun', { x: 300, y: 300 }, false, one.tuning.salvage);
    dropPart(two.floor, 'slip-legs', { x: 300, y: 300 }, false, two.tuning.salvage);
    expect(one.floor.items[0]!.id).toBe(two.floor.items[0]!.id);
    const stage = show(one);
    const model = () => stage.salvage.root.children[0];
    stage.draw(1, one);
    const first = model();
    stage.draw(1, one);
    expect(model()).toBe(first);
    stage.draw(1, two);
    expect(stage.salvage.size).toBe(1);
    expect(model()).not.toBe(first);
  });
});
