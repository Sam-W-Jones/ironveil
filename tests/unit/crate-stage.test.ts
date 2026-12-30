import {
  Mesh,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
  type WebGLRenderer,
} from 'three';
import { describe, expect, it, vi } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { PLACE_IDS } from '../../src/data/modelIds';
import type { Rect } from '../../src/data/schemas';
import { cratesOf } from '../../src/sim/crates';
import { STEPS_PER_SECOND } from '../../src/sim/time';
import { createWorld, statsOf, type World } from '../../src/sim/world';
import { BLOCK_SCALE } from '../../src/stage/blocks';
import { CrateActors, damageStep } from '../../src/stage/crateActors';
import { buildCrate } from '../../src/stage/crateForms';
import { FightMarks } from '../../src/stage/fightMarks';
import { spaceOf } from '../../src/stage/fightStage';
import type { Moment } from '../../src/stage/moment';
import { RoomModel } from '../../src/stage/roomModel';
import { roomYOf } from '../../src/stage/space';

/** Crates as the stage shows them (plan, Phase 9). None of this needs a graphics card. */

const content = loadBuiltInContent();
const space = spaceOf(tuning.stage);
/** The floor is painted once by the renderer, which none of this needs. */
const noRenderer = {
  getRenderTarget: () => null,
  setRenderTarget() {},
  render() {},
} as unknown as WebGLRenderer;
const crate = (x: number, y: number, w = 48, h = 48): Rect => ({ x, y, w, h });

/** A world with these crates in the sandbox's room, in place of its cover, and `cover` beside them. */
function worldWith(rects: Rect[], cover: Rect[] = []): World {
  const world = createWorld({ seed: 1, tuning: structuredClone(tuning), content });
  world.arena = { ...world.arena, bench: undefined, crates: rects, cover: [...cover, ...rects] };
  world.crates = cratesOf(world.arena, []);
  return world;
}

function show(world: World) {
  const actors = new CrateActors();
  const marks = new FightMarks(space);
  const build = (): void => actors.build(world, 'yards', space, true);
  build();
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
      mesh: { shadow: true, decals: false },
    };
    marks.begin(moment.dt, world.tuning.sparks);
    actors.draw(moment);
    marks.end();
  };
  /** The meshes it shows: the crates themselves, then their shade. */
  const meshes = (): Mesh<BufferGeometry>[] => {
    const found: Mesh<BufferGeometry>[] = [];
    actors.root.traverse((one) => one instanceof Mesh && found.push(one));
    return found;
  };
  /** Every corner of the crates that is drawn, in room pixels. */
  const corners = (): Vector3[] => {
    const position = meshes()[0].geometry.getAttribute('position');
    return Array.from({ length: position.count }, (_, i) => {
      const point = new Vector3().fromBufferAttribute(position, i).multiplyScalar(BLOCK_SCALE);
      return point.set(point.x, point.y, roomYOf(space, point.z));
    });
  };
  return { actors, marks, build, draw, meshes, corners };
}

const spread = (points: readonly Vector3[], of: 'x' | 'y' | 'z'): [least: number, most: number] =>
  points.reduce<[number, number]>(
    ([a, b], point) => [Math.min(a, point[of]), Math.max(b, point[of])],
    [Infinity, -Infinity],
  );

/** Whether two pictures of the same crates differ. */
const moved = (a: readonly Vector3[], b: readonly Vector3[]): boolean =>
  a.some((point, i) => point.distanceTo(b[i]) > 0.05);

describe('a crate that stands', () => {
  it.each([
    [48, 48],
    [16, 16],
    [100, 40],
    [40, 110],
    [130, 90],
  ])('fills its block of %i by %i, up to where shots stop', (w, h) => {
    const { draw, corners } = show(worldWith([crate(300, 200, w, h)]));
    draw();
    const points = corners();
    // Its boards end unevenly, but never past its block by more than a pixel.
    for (const [axis, from, to] of [
      ['x', 300, 300 + w],
      ['z', 200, 200 + h],
    ] as const) {
      const [least, most] = spread(points, axis);
      expect(least).toBeGreaterThan(from - 1);
      expect(least).toBeLessThan(from + 2);
      expect(most).toBeLessThan(to + 1);
      expect(most).toBeGreaterThan(to - 2);
    }
    expect(Math.abs(spread(points, 'y')[1] - space.plane)).toBeLessThan(3);
  });

  it.each([10, 80])('is drawn whole with the plane tuned to %i px', (plane) => {
    const shape = buildCrate({ width: 1.2, height: plane / BLOCK_SCALE, depth: 1.6 }, 1.345, 1);
    expect(shape.position.every(Number.isFinite)).toBe(true);
    expect(shape.pieces.length).toBeGreaterThan(8);
  });

  it('shows its damage in two steps, from a third and from two thirds of its health', () => {
    expect([0, 29, 30, 59, 60, 89].map((damage) => damageStep(damage, 90))).toEqual([
      0, 0, 1, 1, 2, 2,
    ]);
    const world = worldWith([crate(300, 200), crate(500, 200)]);
    const { draw, corners, actors } = show(world);
    const looks = [0, 0.4, 0.7].map((lost) => {
      world.crates[0].damage = lost * world.tuning.crates.health;
      draw();
      expect(actors.report()[0].step).toBe(Math.floor(lost * 3));
      return corners();
    });
    expect(moved(looks[0], looks[1])).toBe(true);
    expect(moved(looks[1], looks[2])).toBe(true);
    // The other one is as it was.
    expect(moved(looks[0].slice(-200), looks[2].slice(-200))).toBe(false);
  });

  it('shakes a little when it is hit, and then stands still at no cost', () => {
    const world = worldWith([crate(300, 200)]);
    const { draw, corners, meshes } = show(world);
    draw();
    const still = corners();
    const position = meshes()[0].geometry.getAttribute('position') as unknown as {
      version: number;
    };
    const written = position.version;
    world.tick += 1;
    draw();
    expect(position.version, 'written again with nothing changed').toBe(written);
    world.crates[0].sinceHit = 2;
    draw();
    const shaken = corners();
    expect(moved(still, shaken)).toBe(true);
    const { shakePx, shakeMs } = world.tuning.crateLook;
    shaken.forEach((point, i) => expect(point.distanceTo(still[i])).toBeLessThan(shakePx * 2));
    world.crates[0].sinceHit = Math.ceil((shakeMs / 1000) * STEPS_PER_SECOND) + 1;
    draw();
    expect(moved(still, corners())).toBe(false);
  });
});

describe('a crate that breaks', () => {
  it('comes apart into pieces that fly a short way, and lie flat on the floor from then on', () => {
    const world = worldWith([crate(300, 200)]);
    const { draw, corners } = show(world);
    world.crates[0].damage = world.tuning.crates.health;
    world.crates[0].sinceBroken = 1;
    draw(0);
    const high = spread(corners(), 'y')[1];
    expect(high).toBeGreaterThan(space.plane / 2);
    world.crates[0].sinceBroken = 90;
    draw();
    const lying = corners();
    expect(spread(lying, 'y')[1], 'the highest corner of the litter').toBeLessThan(8);
    expect(spread(lying, 'y')[0]).toBeGreaterThan(-3);
    const reach = world.tuning.crateLook.throwPx + 48;
    for (const axis of ['x', 'z'] as const) {
      const middle = axis === 'x' ? 324 : 224;
      const [least, most] = spread(lying, axis);
      expect(least).toBeGreaterThan(middle - reach);
      expect(most).toBeLessThan(middle + reach);
    }
    world.crates[0].sinceBroken = 9000;
    draw();
    expect(moved(lying, corners())).toBe(false);
  });

  it('leaves its pieces where they were if the room is made again', () => {
    const world = worldWith([crate(300, 200), crate(360, 200)]);
    const { draw, corners, build } = show(world);
    world.crates[0].sinceBroken = 200;
    draw();
    const lying = corners();
    // It is out of the arena by then, as is one that broke after it.
    world.arena = { ...world.arena, crates: [], cover: [] };
    world.tuning.cover.lidLight *= 1.5;
    build();
    draw();
    expect(moved(lying, corners())).toBe(false);
  });

  it('keeps the middle of every piece clear of the blocks round it, and off the walls', () => {
    const beside = { x: 350, y: 180, w: 60, h: 100 };
    const world = worldWith([crate(300, 200), crate(26, 26)], [beside]);
    const { draw, corners } = show(world);
    for (const one of world.crates) one.sinceBroken = 200;
    draw();
    const { floor } = world.arena;
    for (const { x, z } of corners()) {
      expect(x).toBeGreaterThan(floor.x - 24);
      expect(z).toBeGreaterThan(floor.y - 24);
      const inside =
        x > beside.x + 28 && x < beside.x + beside.w - 28 && z > beside.y + 28 && z < beside.y + 72;
      expect(inside, `a piece under the block at ${x}, ${z}`).toBe(false);
    }
  });

  it('throws up dull dust and nothing that lights up', () => {
    const world = worldWith([crate(300, 200)]);
    const { draw, marks } = show(world);
    const puffs = vi.spyOn(marks, 'inAir');
    const others = (['light', 'onFloor', 'onPlane', 'jet', 'throw'] as const).map((name) =>
      vi.spyOn(marks, name),
    );
    draw();
    expect(puffs).not.toHaveBeenCalled();
    world.crates[0].sinceBroken = 3;
    draw();
    expect(puffs).toHaveBeenCalled();
    for (const [, , look, share = 1] of puffs.mock.calls) {
      expect(look.light ?? 0).toBe(0);
      expect(share).toBeLessThanOrEqual(world.tuning.crateLook.dustAlpha);
    }
    for (const other of others) expect(other).not.toHaveBeenCalled();
    puffs.mockClear();
    world.crates[0].sinceBroken = 60;
    draw();
    expect(puffs).not.toHaveBeenCalled();
  });

  it('takes its shade off the floor', () => {
    const world = worldWith([crate(300, 200), crate(500, 200)]);
    const { draw, meshes } = show(world);
    draw();
    const strength = meshes()[1].geometry.getAttribute('strength');
    expect(strength.getX(0)).toBe(1);
    world.crates[0].sinceBroken = 60;
    draw();
    expect([strength.getX(0), strength.getX(4)]).toEqual([0, 1]);
  });
});

describe('the crates of a room', () => {
  it('are one mesh and one sheet of shade, however many there are and whatever became of them', () => {
    const world = worldWith([crate(300, 200), crate(400, 200), crate(500, 200), crate(600, 200)]);
    const { draw, meshes, actors, build } = show(world);
    world.crates[1].damage = 0.8 * world.tuning.crates.health;
    world.crates[2].sinceBroken = 10;
    world.crates[3].sinceBroken = 500;
    draw();
    expect(meshes()).toHaveLength(2);
    expect(actors.report().map(({ broken }) => broken)).toEqual([null, null, 10 / 60, 500 / 60]);
    world.crates = [];
    build();
    draw();
    expect(meshes()).toHaveLength(0);
  });

  it('leave nothing behind over ten rooms, and neither does the cover', () => {
    const world = worldWith([crate(300, 200)]);
    const { draw, actors, build } = show(world);
    /** All that was ever drawn, which is what the graphics card is given, and has not been let go. */
    const kept = new Set<BufferGeometry | Material>();
    const note = (root: Object3D): void =>
      root.traverse((one) => {
        if (!(one instanceof Mesh)) return;
        for (const thing of [one.geometry, one.material] as (BufferGeometry | Material)[]) {
          if (kept.has(thing)) continue;
          kept.add(thing);
          const gone = (): void => {
            kept.delete(thing);
            (thing as Material).removeEventListener('dispose', gone);
          };
          (thing as Material).addEventListener('dispose', gone);
        }
      });
    const counts: number[] = [];
    let room: RoomModel | null = null;
    for (let i = 0; i < 10; i++) {
      const cover = [crate(100 + i, 300, 72, 72), crate(700, 300, 40, 180)];
      const { arena } = worldWith(
        [crate(300 + i, 200), crate(500, 200, 60 + (i % 3) * 8, 40)],
        cover,
      );
      world.arena = arena;
      world.crates = cratesOf(arena, []);
      world.crates[0].sinceBroken = 5;
      build();
      draw();
      room?.dispose();
      const plan = { arena, place: PLACE_IDS[i % 3], doorways: [] };
      room = new RoomModel(noRenderer, plan, space, tuning, tuning.floor, 1, true);
      note(actors.root);
      note(room.root);
      counts.push(kept.size);
    }
    expect(new Set(counts).size, counts.join()).toBe(1);
    actors.dispose();
    room?.dispose();
    expect(kept.size).toBe(0);
  });
});
