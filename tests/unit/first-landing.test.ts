import { Mesh, Vector3, type BufferGeometry, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { firstLanding } from '../../src/data/sceneContent';
import type { CueOf } from '../../src/data/sceneSchemas';
import type { Mech } from '../../src/models/mech';
import type { SlotName } from '../../src/sim/build';
import { visit } from '../../src/sim/run';
import { createWorld, step, type World } from '../../src/sim/world';
import { NO_INPUT } from '../../src/sim/player';
import { defaultTuning } from '../../src/config/tuning';
import { stanceOnLegs } from '../../src/stage/scenes/begin';
import { depthOf } from '../../src/stage/space';
import { arrived, book, content, LEGS, stageScene } from './sceneStage';

/** The landing every run begins with: one knee and one fist on the floor, whatever the mech is made of. */

const scene = firstLanding(book)!;
const CORES = [...content.parts.values()].flatMap((it) => (it.slot === 'core' ? [it.id] : []));

/** What is at rest on the floor is within this of it, in model units. */
const TOUCH = 0.3;

const keyAt = (pose: string, nth = 0): number =>
  scene.cast.mech!.pose.filter((key) => key.pose === pose).at(nth)!.at;
const holds = [keyAt('fistDown') + 0.02, keyAt('fistDown', -1) - 0.01] as const;
const blow = scene.cues.find((cue): cue is CueOf<'blow'> => cue.kind === 'blow')!;

function built(slots: Partial<Record<SlotName, string | null>>, seed = 3): World {
  const build = { ...content.builds.get('start')!.slots, ...slots } as never;
  const world = createWorld({ seed, tuning: defaultTuning(), content, build, mode: 'run' });
  visit(world, 0, 'start');
  step(world, NO_INPUT);
  return world;
}

/** The lowest point of what hangs from a joint, over the floor in model units: with `own` only of the piece itself. */
function low(node: Object3D | undefined, unit: number, own = false): number {
  const at = new Vector3();
  let lowest = Infinity;
  const look = (it: Object3D): void => {
    const points = (it as unknown as { geometry?: BufferGeometry }).geometry?.getAttribute(
      'position',
    );
    for (let i = 0; points && i < points.count; i++) {
      lowest = Math.min(lowest, at.fromBufferAttribute(points, i).applyMatrix4(it.matrixWorld).y);
    }
  };
  if (own) node?.children.forEach(look);
  else node?.traverse(look);
  return lowest / unit;
}

const staged = (world: World, seed = 5) => {
  const stage = stageScene(world, { scene, seed });
  const mech = (): Mech => {
    const shown = stage.mech.shown!;
    shown.rig.root.updateMatrixWorld(true);
    return shown;
  };
  return { ...stage, mech, unit: world.tuning.stage.modelScale };
};

describe('on one knee', () => {
  const cases = LEGS.flatMap((legs) => CORES.map((core) => ({ legs, core })));

  it.each(cases)('stands on what it seems to stand on: $core on $legs', ({ legs, core }) => {
    const world = built({ legs, core });
    const { playTo, mech, unit } = staged(world);
    const stance = stanceOnLegs(world.player.build, content);
    for (const at of holds) {
      playTo(at);
      const { rig, under, feet } = mech();
      const { nodes } = rig;
      const hands = [low(nodes.leftHand, unit, true), low(nodes.rightHand, unit, true)];
      const down = Math.min(...hands);
      if (under) {
        for (const foot of feet) expect(Math.abs(low(foot, unit))).toBeLessThan(TOUCH);
        // Tracks lie between it and the floor: its fist is on its own hull.
        if (stance === 'tracks') continue;
      } else {
        const knees = [low(nodes.leftShin, unit, true), low(nodes.rightShin, unit, true)];
        expect(Math.min(...knees), 'knee').toBeLessThan(0.4);
        expect(Math.min(...knees), 'knee').toBeGreaterThan(-TOUCH);
        for (const foot of [nodes.leftFoot, nodes.rightFoot]) {
          expect(Math.abs(low(foot, unit, true)), 'foot').toBeLessThan(TOUCH);
        }
      }
      expect(Math.abs(down), 'fist').toBeLessThan(TOUCH);
      // The other hand is thrown back, well clear of the floor.
      expect(Math.max(...hands), 'the other hand').toBeGreaterThan(2.5);
    }
  });

  it('has the fist on the gun, and the gun on the floor, where both hands have one', () => {
    for (const legs of LEGS) {
      const world = arrived(3, 0, 'light', legs);
      if (stanceOnLegs(world.player.build, content) === 'tracks') continue;
      const { playTo, mech, unit } = staged(world);
      playTo(holds[1]);
      const { parts } = mech();
      const guns = [low(parts.left?.root, unit), low(parts.right?.root, unit)];
      expect(Math.abs(Math.min(...guns)), legs).toBeLessThan(0.4);
      expect(Math.max(...guns), legs).toBeGreaterThan(1.5);
    }
  });

  it('plants the hand that is freer, and neither with a blade and a shield', () => {
    const planted = (slots: Partial<Record<SlotName, string>>, seed: number): string => {
      const { run, playTo } = staged(built(slots), seed);
      playTo(holds[1]);
      const { leftArm, rightArm } = run.mech!.act!;
      return `${leftArm.plant > 0.9 ? 'left' : ''}${rightArm.plant > 0.9 ? 'right' : ''}`;
    };
    for (const seed of [1, 2, 3, 4]) {
      expect(planted({ leftArm: 'bulwark-shield', rightArm: 'autocannon' }, seed)).toBe('right');
      expect(planted({ leftArm: 'autocannon', rightArm: 'arc-blade' }, seed)).toBe('left');
      expect(planted({ leftArm: 'bulwark-shield', rightArm: 'arc-blade' }, seed)).toBe('');
    }
    // With a gun in each, it is one or the other.
    const guns = { leftArm: 'autocannon', rightArm: 'autocannon' };
    expect(new Set([1, 2, 3, 4, 5, 6, 7, 8].map((seed) => planted(guns, seed)))).toEqual(
      new Set(['left', 'right']),
    );
  });

  it('is still but not frozen, and its eyes come on as it looks up', () => {
    const { run, playTo } = staged(built({}));
    playTo(blow.at + 0.03);
    expect(run.mech!.lights).toBeLessThan(0.05);
    expect(run.mech!.glow).toBeGreaterThan(0.5);
    playTo(keyAt('lookUp'));
    expect(run.mech!.lights).toBeGreaterThan(0.95);
    expect(run.mech!.flies).toBe(false);
    playTo(0.99);
    expect(run.mech!.flies).toBe(true);
  });
});

describe('the light it is seen in', () => {
  // Bright plates that move fast from near flicker over more of the picture than they may.
  it.each([
    [0, true],
    [2, false],
  ])('is less than that of the room in sector %i: %s, until it is back', (sector, less) => {
    // One that puts out no light of its own.
    const plain = book.scenes.get('skid')!;
    const { run, playTo } = stageScene(arrived(3, sector), { scene: plain, seed: 5 });
    playTo(0.4);
    if (less) expect(run.dark).toBeGreaterThan(0.4);
    else expect(run.dark).toBe(0);
    playTo(1);
    expect(run.dark).toBeCloseTo(0, 6);
  });
});

describe('the blow', () => {
  const blows = (world: World, joins = false) => {
    const told: { strength: number; share: number }[] = [];
    const stage = stageScene(world, {
      ...{ scene, seed: 5, joins },
      struck: (strength) => told.push({ strength, share: stage.run.share }),
    });
    return { ...stage, told };
  };

  it('is told of once, as the feet come down, and so it is after the launch', () => {
    const { path } = scene.cast.mech!;
    const down = path.find(({ up, hidden }) => up === 0 && !hidden)!.at;
    expect(blow.at).toBeCloseTo(down, 6);
    for (const joins of [false, true]) {
      const { told, playTo, run } = blows(built({}), joins);
      expect(run.share).toBeCloseTo(joins ? scene.joins : 0, 2);
      playTo(1);
      expect(told).toHaveLength(1);
      expect(told[0]!.strength).toBe(1);
      expect(told[0]!.share).toBeCloseTo(blow.at, 1);
    }
    // Then it comes close behind what the launch ended with.
    expect((blow.at - scene.joins) * 6.3).toBeLessThan(0.8);
    expect(scene.joins).toBeGreaterThan(0);
  });

  it('breaks the floor, whose pieces are gone from it again before play goes on', () => {
    const { run, playTo } = blows(built({}));
    const plates = (): Mesh[] => {
      const seen: Mesh[] = [];
      run.root.traverseVisible((it) => {
        if (it instanceof Mesh && it.geometry.getAttribute('uv') && it.frustumCulled === false) {
          seen.push(it);
        }
      });
      return seen;
    };
    playTo(blow.at - 0.02);
    // The scraps that lie about are there from the first.
    const before = plates().length;
    playTo(blow.at + 0.1);
    expect(plates().length).toBe(before + 1);
    playTo(0.999);
    expect(plates().length).toBe(0);
  });

  it('throws up what stands near, the nearer the higher, and leaves it as it was', () => {
    const { run, playTo } = blows(built({}));
    const { player, tuning } = built({});
    const at = (units: number) => ({
      x: player.x + units * tuning.stage.modelScale,
      y: player.y,
      w: 10,
      h: 10,
    });
    const top = [8, 20, 60].map((units) => ({ units, up: 0 }));
    playTo(1, () => {
      for (const each of top) each.up = Math.max(each.up, run.jolt(at(each.units))?.up ?? 0);
    });
    expect(top[0]!.up).toBeGreaterThan(top[1]!.up);
    expect(top[1]!.up).toBeGreaterThan(0);
    expect(top[2]!.up).toBe(0);
    expect(run.jolt(at(8))).toBeNull();
  });
});

describe('from one run to the next', () => {
  it('is seen from one side or the other', () => {
    const sides = new Set<string>();
    for (let seed = 0; seed < 24; seed++) {
      const { run, playTo, space } = staged(built({}), seed);
      playTo(holds[1]);
      const { x, z } = run.camera.position;
      const mech = run.mech!;
      const round = Math.atan2(x - mech.x, z - depthOf(space, mech.y)) - mech.yaw;
      sides.add(
        String(Math.round((Math.atan2(Math.sin(round), Math.cos(round)) * 180) / Math.PI / 20)),
      );
    }
    expect(sides.size).toBeGreaterThanOrEqual(3);
  });
});
