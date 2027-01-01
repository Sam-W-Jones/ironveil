import { Mesh, Vector3, type BufferGeometry, type Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { firstLanding } from '../../src/data/sceneContent';
import type { CueOf } from '../../src/data/sceneSchemas';
import type { Mech } from '../../src/models/mech';
import { SIDES } from '../../src/models/motion';
import { placeOutlet } from '../../src/models/part';
import type { SlotName } from '../../src/sim/build';
import { visit } from '../../src/sim/run';
import { createWorld, step, type World } from '../../src/sim/world';
import { NO_INPUT } from '../../src/sim/player';
import { defaultTuning } from '../../src/config/tuning';
import { stanceOnLegs } from '../../src/stage/scenes/begin';
import { depthOf } from '../../src/stage/space';
import { turnBetween } from '../../src/stage/footwork';
import type { SceneRun } from '../../src/stage/scenes/sceneRun';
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

/** How high over the floor the knee itself is, in model units: the top third of the shin, whose other end is the ankle. */
function kneeOf(shin: Object3D, unit: number): number {
  const at = new Vector3();
  let lowest = Infinity;
  for (const it of shin.children) {
    const points = (it as Mesh).geometry?.getAttribute('position');
    for (let i = 0; points && i < points.count; i++) {
      if (at.fromBufferAttribute(points, i).y < -0.9) continue;
      lowest = Math.min(lowest, at.applyMatrix4(it.matrixWorld).y);
    }
  }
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
        const shins = [nodes.leftShin, nodes.rightShin];
        if (stance === 'plain') {
          const knee = Math.min(...shins.map((shin) => kneeOf(shin, unit)));
          expect(knee, 'knee').toBeLessThan(0.4);
          expect(knee, 'knee').toBeGreaterThan(-TOUCH);
        } else {
          // Knees that bend backward cannot kneel: it reaches far back with one leg instead, on the edge of that foot.
          const [left, right] = [nodes.leftFoot, nodes.rightFoot].map((foot) =>
            rig.root.worldToLocal(foot.getWorldPosition(new Vector3())),
          );
          expect(Math.abs(left!.z - right!.z), 'a long step').toBeGreaterThan(4);
        }
        for (const shin of shins) expect(low(shin, unit, true), 'shin').toBeGreaterThan(-0.5);
        for (const foot of [nodes.leftFoot, nodes.rightFoot]) {
          // With what it wears: runners and folded soles reach lower than the foot they are on.
          expect(Math.abs(low(foot, unit)), 'foot').toBeLessThan(TOUCH);
        }
      }
      expect(Math.abs(down), 'fist').toBeLessThan(TOUCH);
      // The other hand is thrown back, well clear of the floor.
      expect(Math.max(...hands), 'the other hand').toBeGreaterThan(2.5);
    }
  });

  it('has its fist on the floor and its gun turned clear of it, where both hands have one', () => {
    for (const legs of LEGS) {
      const world = arrived(3, 0, 'light', legs);
      if (stanceOnLegs(world.player.build, content) === 'tracks') continue;
      const { run, playTo, mech, unit } = staged(world);
      playTo(holds[1]);
      const { parts, rig } = mech();
      const [side, other] = run.mech!.act!.leftArm.plant > 0.9 ? SIDES : [...SIDES].reverse();
      const touch = [low(rig.nodes[`${side!}Hand`], unit, true), low(parts[side!]!.root, unit)];
      expect(Math.abs(Math.min(...touch)), legs).toBeLessThan(0.4);
      expect(low(parts[other!]!.root, unit), legs).toBeGreaterThan(1.5);
      const [muzzle, fist] = [new Vector3(), new Vector3()];
      placeOutlet(parts[side!]!.muzzles[0]!, muzzle, new Vector3());
      expect(muzzle.y, legs).toBeGreaterThan(
        rig.nodes[`${side!}Hand`].getWorldPosition(fist).y + 0.5 * unit,
      );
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

  // A polished plate that turns past a lamp flares for a frame or two.
  it('finds its plates dull from near, and as polished as in the fight once it is back', () => {
    const { run, playTo } = staged(built({}));
    playTo(holds[1]);
    expect(run.matte).toBeCloseTo(scene.matte, 6);
    expect(scene.matte).toBeGreaterThan(0.4);
    playTo(1);
    expect(run.matte).toBeCloseTo(0, 6);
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
      const { told, playTo } = blows(built({}), joins);
      playTo(1);
      expect(told).toHaveLength(1);
      expect(told[0]!.strength).toBe(1);
      expect(told[0]!.share).toBeCloseTo(blow.at, 1);
    }
    // It comes close behind what the launch ended with.
    expect(blow.at * staged(built({})).run.seconds).toBeLessThan(0.6);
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

/** Where a joint is in the picture: from -1 to 1 across it, and up it. */
function inPicture(run: SceneRun, node: Object3D): { x: number; y: number } {
  const { x, y } = node.getWorldPosition(new Vector3()).project(run.camera);
  return { x, y };
}

describe('the picture of it', () => {
  // The black bars take so much of the top and the bottom of it.
  const open = 1 - 2 * defaultTuning().scenes.bar;
  const builds = ['start', 'light', 'heavy'];

  it.each(builds)(
    'shows its face, its fist and the arm it throws back, however it is turned: %s',
    (id) => {
      for (let seed = 0; seed < 12; seed++) {
        const { run, playTo, mech, space } = staged(arrived(3, 0, id), seed);
        for (const at of holds) {
          playTo(at);
          const { nodes } = mech().rig;
          const left = run.mech!.act!.leftArm.plant > 0.9;
          const fist = inPicture(run, left ? nodes.leftHand : nodes.rightHand);
          const thrown = inPicture(run, left ? nodes.rightHand : nodes.leftHand);
          const head = inPicture(run, nodes.head);
          for (const { x, y } of [fist, thrown, head]) {
            expect(Math.abs(x)).toBeLessThan(0.95);
            expect(Math.abs(y)).toBeLessThan(open);
          }
          // Fist low on one side, the other hand high on the other, and the head between them.
          expect(thrown.y).toBeGreaterThan(fist.y + 0.35);
          expect(Math.sign(thrown.x - head.x)).toBe(-Math.sign(fist.x - head.x));
          const { x, z } = run.camera.position;
          const there = run.mech!;
          const round = turnBetween(
            there.yaw,
            Math.atan2(x - there.x, z - depthOf(space, there.y)),
          );
          expect(Math.abs(round)).toBeLessThan(Math.PI / 4);
        }
      }
    },
  );

  it.each(builds)('has the mech in it from the first, and on its feet at the last: %s', (id) => {
    const { run, playTo, mech } = staged(arrived(3, 0, id));
    playTo(0.01);
    playTo(blow.at, () => {
      const { x, y } = inPicture(run, mech().rig.nodes.torso);
      expect(Math.abs(x)).toBeLessThan(0.8);
      expect(Math.abs(y)).toBeLessThan(1);
    });
    playTo(keyAt('squared') + 0.02);
    for (const node of [mech().rig.nodes.head, ...mech().feet]) {
      expect(Math.abs(inPicture(run, node).y)).toBeLessThan(open);
    }
  });
});

describe('whatever it holds', () => {
  /** One arm part of each form there is. */
  const arms = new Map(
    [...content.parts.values()].flatMap((it) =>
      it.slot === 'arm' && it.upgrade === undefined ? [[it.model.form, it.id] as const] : [],
    ),
  );
  /** The farthest any corner of the mech is from the middle of the picture between two moments: 1 is its edge. */
  const farthest = (world: World, from: number, to: number): number => {
    const { run, playTo, mech } = stageScene(world, { scene, seed: 1, joins: true });
    const at = new Vector3();
    let far = 0;
    playTo(
      to,
      () => {
        if (run.share < from) return;
        run.camera.updateMatrixWorld();
        const root = mech.shown!.rig.root;
        root.updateMatrixWorld(true);
        root.traverseVisible((it) => {
          if (!(it instanceof Mesh)) return;
          const points = (it.geometry as BufferGeometry).getAttribute('position');
          for (let i = 0; i < points.count; i += 5) {
            at.fromBufferAttribute(points, i).applyMatrix4(it.matrixWorld).project(run.camera);
            far = Math.max(far, Math.abs(at.x), Math.abs(at.y));
          }
        });
      },
      1 / 10,
    );
    return far;
  };

  it.each([...arms])(
    'keeps all of a %s in each hand in the picture while it kneels',
    (_form, id) => {
      for (const legs of ['biped-legs', 'sprint-legs'])
        expect(
          farthest(built({ legs, leftArm: id, rightArm: id }), blow.at + 0.04, 0.7),
          legs,
        ).toBeLessThan(1.02);
    },
  );
});

describe('from one run to the next', () => {
  const roundOf = (seed: number, slots: Partial<Record<SlotName, string | null>>): number => {
    // Seeds as far apart as the game's own are.
    const { run, playTo, space } = staged(built(slots), 13 + seed * 791_123);
    playTo(holds[1]);
    const { x, z } = run.camera.position;
    const mech = run.mech!;
    const round = Math.atan2(x - mech.x, z - depthOf(space, mech.y));
    return (turnBetween(mech.yaw, round) * 180) / Math.PI;
  };

  it('is seen from farther round one time than another, and from the other side with the other fist', () => {
    const rounds = Array.from({ length: 24 }, (_, seed) => roundOf(seed, {}));
    expect(Math.max(...rounds) - Math.min(...rounds)).toBeGreaterThan(25);
    const guns = { leftArm: 'autocannon', rightArm: 'autocannon' };
    const both = Array.from({ length: 8 }, (_, seed) => roundOf(seed, guns));
    expect(Math.max(...both) - Math.min(...both)).toBeGreaterThan(35);
  });
});
