import { Box3, Mesh, Vector3, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { applySettings } from '../../src/save/applySettings';
import { createEnemy } from '../../src/sim/enemies';
import { visit } from '../../src/sim/run';
import { dropPart } from '../../src/sim/salvage';
import { stepsIn } from '../../src/sim/time';
import { createWorld, rebuildArena, type World } from '../../src/sim/world';
import { burstTimes } from '../../src/stage/bossFall';
import { roomYOf } from '../../src/stage/space';
import { makeBody } from '../../src/stage/enemyBody';
import { spaceOf } from '../../src/stage/fightStage';
import { show } from './stages';

/** A boss coming apart (plan, Phase 7), from a fall made up here: who, where, and how long ago. */

const BOSSES = [
  ['gatekeeper', 0],
  ['loom', 1],
  ['paragon', 2],
] as const;
const FALL = stepsIn(tuning.run.bossFallMs);

/** The boss's room with the boss in it, seen once, and a way to set how long ago it was destroyed. */
function fight(id: string, sector: number, seen = true) {
  const world = createWorld({
    seed: 5,
    tuning: structuredClone(tuning),
    content: loadBuiltInContent(),
    mode: 'run',
  });
  visit(world, sector, 'boss');
  world.enemies.length = 0;
  const def = world.content.enemies.get(id)!;
  const { width, height } = world.arena;
  const boss = createEnemy(900, def, { x: width / 2, y: height * 0.35 }, 1, world.rng);
  boss.age = 10_000;
  const stage = show(world);
  if (seen) world.enemies.push(boss);
  world.tick = 100;
  stage.draw();
  const before = heights(stage.enemies.root);
  boss.harm = def.health * 2;
  world.enemies.length = 0;
  /** Draws it as it is `age` steps in, or with only the wreck left, past the end. */
  const at = (age: number, alpha = 1): void => {
    world.tick = 101 + age;
    const { x, y, facing } = boss;
    world.run!.fall = age <= FALL ? { enemyId: id, x, y, facing, age } : null;
    stage.draw(alpha);
  };
  return { world, boss, stage, at, before };
}

/** Every mesh that shows under a node. */
function meshes(root: Object3D): Mesh[] {
  const found: Mesh[] = [];
  root.updateMatrixWorld(true);
  root.traverseVisible((node) => {
    if (node instanceof Mesh) found.push(node);
  });
  return found;
}

const boxes = (root: Object3D): Box3[] =>
  meshes(root).map((mesh) => {
    const geometry = (mesh as Mesh).geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    return geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld);
  });
/** How low and how high anything reaches, and how high it is on the whole, by its corners. */
const heights = (root: Object3D) => {
  let [low, high, sum, all] = [Infinity, -Infinity, 0, 0];
  const corner = new Vector3();
  for (const mesh of meshes(root)) {
    const { index, attributes } = mesh.geometry;
    const count = index?.count ?? attributes.position!.count;
    for (let i = 0; i < count; i++) {
      corner.fromBufferAttribute(attributes.position!, index?.getX(i) ?? i);
      const { y } = corner.applyMatrix4(mesh.matrixWorld);
      low = Math.min(low, y);
      high = Math.max(high, y);
      sum += y;
    }
    all += count;
  }
  return { low, high, middle: sum / all };
};
const places = (root: Object3D): number[] =>
  meshes(root).flatMap((mesh) => mesh.matrixWorld.elements.map((n) => Math.round(n * 1000) / 1000));

describe.each(BOSSES)('the fall of the %s', (id, sector) => {
  it('breaks it into pieces, a few with each burst, and leaves none of it standing', () => {
    const { stage, at, before } = fight(id, sector);
    at(0);
    const whole = stage.enemies.wreck()!;
    expect(whole.pieces).toBeGreaterThan(20);
    expect(whole.loose).toBe(0);
    // Not one that burns, and nothing has moved yet.
    expect(stage.enemies.bursts()).toEqual([]);
    expect(heights(stage.enemies.root).high).toBeCloseTo(before.high, 0);
    const loose: number[] = [];
    for (let age = 1; age <= FALL * 2; age++) {
      at(age);
      loose.push(stage.enemies.wreck()!.loose);
    }
    expect(new Set(loose).size).toBeGreaterThan(5);
    expect(loose).toEqual([...loose].sort((a, b) => a - b));
    expect(loose.at(-1)).toBe(whole.pieces);
    expect(stage.enemies.wreck()!.share).toBe(1);
    // What lies there is low, but there.
    const { high } = heights(stage.enemies.root);
    expect(high).toBeGreaterThan(5);
    expect(high).toBeLessThan(Math.max(24, before.high * 0.5));
  });

  it('is the same at any age, however it got there', () => {
    const slow = fight(id, sector);
    for (let age = 0; age <= 70; age++) slow.at(age);
    const jump = fight(id, sector);
    jump.at(0);
    jump.at(70);
    expect(places(jump.stage.enemies.root)).toEqual(places(slow.stage.enemies.root));
    // Drawn again with the clock stopped, as when paused, nothing moves.
    slow.stage.draw();
    expect(places(slow.stage.enemies.root)).toEqual(places(jump.stage.enemies.root));
    // Between two steps, it is between the two.
    jump.at(71, 0);
    expect(places(jump.stage.enemies.root)).toEqual(places(slow.stage.enemies.root));
  });

  it('keeps its pieces inside the room, and off the lift and the parts it leaves', () => {
    const { world, boss, stage, at } = fight(id, sector);
    at(0);
    at(FALL * 2);
    const space = spaceOf(world.tuning.stage);
    const { lift } = world.room;
    expect(lift).toBeDefined();
    const { ringRadius, looseRing } = world.tuning.salvage;
    for (const box of boxes(stage.enemies.root)) {
      const x = (box.min.x + box.max.x) / 2;
      const y = roomYOf(space, (box.min.z + box.max.z) / 2);
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(world.arena.width);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(world.arena.height);
      expect(Math.hypot(x - lift!.x, y - lift!.y)).toBeGreaterThan(30);
      for (const side of [-1, 1]) {
        const part = Math.hypot(x - boss.x - side * boss.def.radius, y - boss.y);
        // So that the ring round it stays whole.
        expect(part).toBeGreaterThan(ringRadius * looseRing);
      }
    }
  });

  it('leaves its wreck until you leave the room, and then the body is whole for the next', () => {
    const { world, boss, stage, at, before } = fight(id, sector);
    at(0);
    for (const age of [40, FALL, FALL + 1, FALL * 30]) {
      at(age);
      expect(stage.enemies.wreck(), `${age} steps in`).not.toBeNull();
    }
    visit(world, sector, 'fight');
    stage.draw();
    expect(stage.enemies.wreck()).toBeNull();
    expect(meshes(stage.enemies.root)).toEqual([]);
    boss.harm = 0;
    world.enemies.push(boss);
    // One on thrusters rises and sinks where it hangs, so it is looked at in the same moment.
    world.tick = 100;
    stage.draw();
    expect(heights(stage.enemies.root).high).toBeCloseTo(before.high, 0);
  });

  it('keeps its wreck when a setting has the same room built again', () => {
    const { world, stage, at } = fight(id, sector);
    at(0);
    at(FALL * 2);
    const lying = places(stage.enemies.root);
    rebuildArena(world);
    stage.draw();
    expect(places(stage.enemies.root)).toEqual(lying);
  });

  it('keeps its wreck when the quality changes, and goes on with its fall', () => {
    const { stage, at } = fight(id, sector);
    let thrown = 0;
    at(0);
    at(FALL * 2);
    const { loose, pieces } = stage.enemies.wreck()!;
    expect(loose).toBe(pieces);
    const { throw: pass } = stage.marks;
    stage.marks.throw = (point, burst) => {
      thrown += 1;
      pass.call(stage.marks, point, burst);
    };
    stage.draw(1, undefined, true);
    expect(stage.enemies.wreck()).toMatchObject({ share: 1, pieces, loose });
    expect(meshes(stage.enemies.root)).toHaveLength(pieces);
    // Nor does it burst a second time.
    const half = fight(id, sector);
    for (let age = 0; age <= 60; age++) half.at(age);
    const before = half.stage.enemies.wreck()!.loose;
    half.stage.marks.throw = stage.marks.throw;
    half.stage.draw(1, undefined, true);
    // It stands a little otherwise, so a piece or two may go with another burst.
    expect(Math.abs(half.stage.enemies.wreck()!.loose - before)).toBeLessThan(3);
    expect(thrown).toBe(0);
  });

  it('throws its parts out of the wreck, from its middle to where they lie', () => {
    const { world, boss, stage, at } = fight(id, sector);
    for (let age = 0; age <= FALL; age++) at(age);
    const { salvage } = world.tuning;
    const items = [1, -1].map((side) => {
      const place = { x: boss.x + side * boss.def.radius, y: boss.y };
      return dropPart(world.floor, 'scattergun', place, false, salvage);
    });
    const farther = items.map(() => [] as number[]);
    for (let age = FALL + 1; age <= FALL + 1 + stepsIn(salvage.throwMs); age++) {
      at(age, 0);
      stage.salvage.root.children.forEach(({ position }, i) => {
        farther[i]!.push((position.x - boss.x) * (i === 0 ? 1 : -1));
      });
    }
    for (const way of farther) {
      expect(way[0]).toBeCloseTo(0, 3);
      expect(way).toEqual([...way].sort((a, b) => a - b));
      expect(way.at(-1)).toBeCloseTo(boss.def.radius, 3);
    }
  });

  it('can be shown even if the boss never was', () => {
    const { stage, at } = fight(id, sector, false);
    at(30);
    expect(stage.enemies.wreck()!.loose).toBeGreaterThan(0);
  });
});

describe('a body that sags', () => {
  /** How low and how high a boss's body reaches, in its model's units, `share` of the way down. */
  const sagged = (id: string) => {
    const content = loadBuiltInContent();
    const body = makeBody(content.enemies.get(id)!, content, { decals: false });
    const still = { x: 3, z: 4, yaw: 1, aim: 1, rooted: false, crouch: 0.3 };
    body.land(still);
    for (let i = 0; i < 20; i++) body.pose(still, i / 60, 1 / 60, tuning.walk);
    const stood = heights(body.root);
    const at = (share: number) => {
      body.sag(share);
      return heights(body.root);
    };
    return { stood, at };
  };

  it.each(BOSSES)('starts as the %s stood, sinks, and never through the floor', (id) => {
    const { stood, at } = sagged(id);
    const start = at(0);
    expect(start.low).toBeCloseTo(stood.low, 5);
    expect(start.high).toBeCloseTo(stood.high, 5);
    const down = at(1);
    // One that leans lifts a side, so it is the whole of it that counts.
    expect(down.middle).toBeLessThan(stood.middle - 0.8);
    expect(down.low).toBeGreaterThan(-1.2);
    // By the share alone: there and back is the same.
    expect(at(0)).toEqual(start);
  });

  it('brings one that flies all the way down', () => {
    const { stood, at } = sagged('loom');
    expect(stood.low).toBeGreaterThan(1.5);
    expect(at(1).low).toBeLessThan(0.3);
  });
});

describe('the light of a fall', () => {
  /** The strongest glow and the most sparks in each step of it. */
  const burn = (flashes: boolean) => {
    const { world, stage, at } = fight('gatekeeper', 0);
    applySettings({ flashes }, world.tuning);
    let [strongest, sharpest, before, thrown] = [0, 0, 0, 0];
    const { inAir, throw: pass } = stage.marks;
    let now = 0;
    // Your own mech's lights are in the air too, and are all smaller than a boss's bursts.
    const { thrusterDashPx, muzzlePx } = world.tuning.mechLights;
    const own = Math.max(thrusterDashPx, muzzlePx);
    stage.marks.inAir = (point, radius, look, share = 1) => {
      if (radius > own) now = Math.max(now, share);
      inAir.call(stage.marks, point, radius, look, share);
    };
    stage.marks.throw = (point, burst) => {
      thrown += 1;
      pass.call(stage.marks, point, burst);
    };
    for (let age = 0; age <= FALL; age++) {
      now = 0;
      at(age);
      strongest = Math.max(strongest, now);
      sharpest = Math.max(sharpest, now - before);
      before = now;
    }
    return { strongest, sharpest, thrown, world };
  };

  it('is one burst of sparks and light for each burst', () => {
    const { strongest, thrown, world } = burn(true);
    expect(thrown).toBe(world.tuning.fall.bursts);
    expect(strongest).toBeGreaterThan(0.8);
  });

  it('is soft, and never jumps, with the flashes off', () => {
    const { strongest, sharpest, thrown, world } = burn(false);
    expect(thrown).toBe(world.tuning.fall.bursts);
    expect(strongest).toBeGreaterThan(0);
    expect(strongest).toBeLessThan(0.35);
    expect(sharpest).toBeLessThan(0.05);
  });
});

describe('the bursts of a fall', () => {
  it.each([1, 2, 9, 16])('are %d in order, inside the fall, the last one on its own', (bursts) => {
    const times = burstTimes({ ...tuning.fall, bursts });
    expect(times).toHaveLength(bursts);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(times[0]).toBeGreaterThan(0);
    expect(times.at(-1)).toBeLessThan(1);
  });
});

describe('a boss outside a run', () => {
  it('burns like any other enemy', () => {
    const { world, stage } = fight('gatekeeper', 0);
    (world as { run: World['run'] }).run = null;
    world.tick += 1;
    stage.draw();
    expect(stage.enemies.wreck()).toBeNull();
    expect(stage.enemies.bursts()).toHaveLength(1);
  });
});
