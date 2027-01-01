import { Mesh, PerspectiveCamera, Vector3, type Object3D } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { FALL_AT } from '../../src/launch/acting';
import type { Plan, Quirk } from '../../src/launch/draw';
import { QUIRKS } from '../../src/launch/draw';
import { aboveAt } from '../../src/launch/fall/path';
import { jetsOf, MOST } from '../../src/launch/flames';
import { LaunchScene } from '../../src/launch/launchScene';
import { viewOf } from '../../src/launch/shots';
import { cuesOf, SHOTS, stillAt, type ShotName } from '../../src/launch/timeline';
import type { Build } from '../../src/sim/build';
import { wearOf } from '../../src/stage/wear';

const tuning = defaultTuning();
const content = loadBuiltInContent();
const cues = cuesOf(4000, tuning.launch);
const camera = new PerspectiveCamera(50, 16 / 9, 0.3, 14000);
const made: LaunchScene[] = [];

const planWith = (quirk: Quirk | null, side: 1 | -1 = 1): Plan => ({
  set: { id: 'test', when: 'any', lines: [{ who: 'control', text: 'Go.' }] },
  lines: [{ who: 'control', text: 'Go.' }],
  quirk,
  look: { side, number: 7, ring: 4 },
});

const sceneFor = (slots: Build, quirk: Quirk | null = null, side: 1 | -1 = 1): LaunchScene => {
  const options = { shadow: false, decals: false };
  const scene = new LaunchScene(wearOf(slots, content), planWith(quirk, side), cues, options);
  made.push(scene);
  return scene;
};

/** Puts the scene and the camera as they are in the middle of a shot, or `share` of the way through. */
const show = (scene: LaunchScene, shot: ShotName, share = 0.5, still = false): void => {
  const { from, to } = cues.shots[shot];
  const ms = from + (to - from) * share;
  const view = viewOf(shot, scene.scene(ms));
  camera.position.set(...view.at);
  camera.up.set(0, 1, 0);
  camera.lookAt(...view.to);
  camera.fov = view.fov;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  scene.pose({ shot, ms, dt: 1 / 60, still }, camera, tuning);
};

const start = content.builds.get('start')!.slots;

/** One mech for each thing that changes its shape: every kind of legs, and every arm. */
const builds: [string, Build][] = [...content.builds].map(([id, { slots }]) => [id, slots]);
const arms = [...content.parts.values()].filter(({ slot }) => slot === 'arm').map(({ id }) => id);
for (const { id, slot } of content.parts.values()) {
  if (slot === 'legs' || slot === 'core' || slot === 'back' || slot === 'head') {
    builds.push([id, { ...start, [slot]: id }]);
  }
}
arms.forEach((id, i) =>
  builds.push([id, { ...start, leftArm: id, rightArm: arms[(i + 5) % arms.length] }]),
);
builds.push(['no arms', { ...start, leftArm: null, rightArm: null }]);

/** Those that reach farthest from their middle. */
const WIDE: Readonly<Record<string, Partial<Build>>> = {
  'long arms on six legs': {
    ...{ core: 'overclocked-core', legs: 'siege-legs' },
    ...{ leftArm: 'shock-maul', rightArm: 'charge-lance', back: 'missile-rack' },
  },
  'long guns on tracks': {
    ...{ core: 'overclocked-core', legs: 'crawler-legs' },
    ...{ leftArm: 'rotary-cannon', rightArm: 'siege-mortar', back: 'capacitor-bank' },
  },
  'arms on the neck and the back, on tracks': {
    ...{ core: 'open-frame', legs: 'crawler-legs', head: 'charge-lance' },
    ...{ leftArm: 'arc-blade', rightArm: 'rip-saw', back: 'wrecking-ball' },
  },
  'a maul in each hand': {
    ...{ core: 'overclocked-core', legs: 'sprint-legs' },
    ...{ leftArm: 'shock-maul', rightArm: 'shock-maul', back: 'exchange' },
  },
};

/** From the edge to the last burn, when all of it is in the picture. */
const MIDST = (['over', 'air', 'under'] as const).flatMap((shot) =>
  [0.05, 0.2, 0.4, 0.6, 0.8, 0.999].map((share) => [shot, share] as const),
);

afterEach(() => {
  for (const scene of made.splice(0)) scene.dispose();
});

describe('the launch, for every build', () => {
  it.each(builds)('stands on the sled, is held by its clamps and is seen: %s', (id, slots) => {
    const scene = sceneFor(slots);
    const { size } = scene.rider;
    expect(size.top).toBeGreaterThan(size.shoulder);
    // It stands on both sides of the middle, whatever it stands on.
    expect(size.feet.left.isEmpty() || size.feet.right.isEmpty(), id).toBe(false);
    expect(size.feet.left.max.x).toBeGreaterThan(0);
    expect(size.feet.right.min.x).toBeLessThan(0);
    // Whatever it carries, it has something to fly on, as much on one side of it as on the other.
    const jets = jetsOf(scene.rider);
    expect(jets.length).toBeGreaterThanOrEqual(4);
    expect(jets.length).toBeLessThan(MOST);
    const at = new Vector3();
    const sides = jets.map((jet) => Math.sign(jet.on.localToWorld(at.copy(jet.at)).x));
    for (const side of [1, -1])
      expect(sides.filter((way) => way === side).length).toBeGreaterThanOrEqual(2);
    for (const shot of SHOTS) {
      for (const share of [0.05, 0.5, 0.95]) {
        show(scene, shot, share);
        const { nodes } = scene.rider.mech.rig;
        nodes.torso.getWorldPosition(at);
        expect(Number.isFinite(at.x + at.y + at.z), `${id} ${shot}`).toBe(true);
        expect(Number.isFinite(camera.position.length()), `${id} ${shot}`).toBe(true);
      }
      // Its middle is in the picture, but for the clamps, and for when it is past the camera.
      if (shot === 'clamps' || shot === 'pass') continue;
      show(scene, shot, 0.5);
      at.set(0, size.top * 0.55, 0)
        .applyMatrix4(scene.rider.root.matrixWorld)
        .project(camera);
      if (shot === 'out') expect(at.z).toBeLessThan(1);
      else expect(Math.abs(at.x), `${id} ${shot}`).toBeLessThan(1);
    }
  });
});

describe('the fall', () => {
  /** Where a place is on the picture: 1 is an edge, whichever way. */
  const seen = (at: Vector3): Vector3 => at.clone().project(camera);
  const placeOf = (node: Object3D): Vector3 => seen(node.getWorldPosition(new Vector3()));

  it.each(builds)('has the mech in the picture all the way down: %s', (id, slots) => {
    for (const side of [1, -1] as const) {
      const scene = sceneFor(slots, null, side);
      const { nodes } = scene.rider.mech.rig;
      for (const [shot, shares] of [
        ['over', [0.05, 0.3, 0.5, 0.7, 0.95]],
        ['air', [0.1, 0.4, 0.7]],
        ['under', [0.2, 0.4, 0.6, 0.75, 0.9]],
      ] as const) {
        for (const share of shares) {
          show(scene, shot, share);
          for (const [name, node] of [
            ['head', nodes.head],
            ['chest', nodes.torso],
          ] as const) {
            const { x, y } = placeOf(node);
            expect(Math.abs(x), `${id} ${shot} ${share} ${name} x`).toBeLessThan(0.9);
            expect(Math.abs(y), `${id} ${shot} ${share} ${name} y`).toBeLessThan(0.95);
          }
          // Its feet hang out of the picture only close behind its shoulder.
          if (shot === 'air' || !scene.rider.biped) continue;
          for (const foot of [nodes.leftFoot, nodes.rightFoot])
            expect(Math.abs(placeOf(foot).y), `${id} ${shot} ${share} foot`).toBeLessThan(1);
        }
      }
    }
  });

  it.each(Object.entries(WIDE))('has the tips of the widest in it too: %s', (id, slots) => {
    for (const side of [1, -1] as const) {
      const scene = sceneFor({ ...start, ...slots }, null, side);
      const at = new Vector3();
      for (const [shot, share] of MIDST) {
        show(scene, shot, share);
        let [across, up] = [0, 0];
        scene.rider.mech.rig.root.traverseVisible((node) => {
          if (!(node instanceof Mesh)) return;
          const places = (node as Mesh).geometry.getAttribute('position');
          for (let i = 0; i < places.count; i += 3) {
            at.fromBufferAttribute(places, i).applyMatrix4(node.matrixWorld).project(camera);
            [across, up] = [Math.max(across, Math.abs(at.x)), Math.max(up, Math.abs(at.y))];
          }
        });
        expect(across, `${id} ${side} ${shot} ${share}`).toBeLessThan(1);
        expect(up, `${id} ${side} ${shot} ${share}`).toBeLessThan(1);
      }
    }
  });

  it.each([...content.builds])('is one picture from the ship to the cloud: %s', (id, { slots }) => {
    // Out of the ship, over the edge, and down through the air: the shots change, and nothing is cut.
    for (const side of [1, -1] as const) {
      const scene = sceneFor(slots, null, side);
      const looks = (['out', 'over', 'air'] as const).map((shot) =>
        [0, 1].map((share) => {
          const { from, to } = cues.shots[shot];
          const ms = from + (to - from) * share - (share ? 1e-3 : 0);
          show(scene, shot, share ? 1 - 1e-6 : 0);
          const view = viewOf(shot, scene.scene(ms));
          return { ...view, chest: placeOf(scene.rider.mech.rig.nodes.torso) };
        }),
      );
      for (let i = 1; i < looks.length; i++) {
        const [before, after] = [looks[i - 1]![1]!, looks[i]![0]!];
        expect(before.fov, id).toBeCloseTo(after.fov, 1);
        expect(before.roll, id).toBeCloseTo(after.roll, 1);
        expect(before.chest.distanceTo(after.chest), `${id} ${side} ${i}`).toBeLessThan(0.02);
      }
    }
  });

  it('is seen from behind and above, and past its back the camera looks down', () => {
    const way = new Vector3();
    for (const side of [1, -1] as const) {
      const scene = sceneFor(start, null, side);
      const chest = scene.rider.mech.rig.nodes.torso;
      const downAt = (shot: ShotName, share: number): number => {
        show(scene, shot, share);
        expect(camera.position.y).toBeGreaterThan(chest.getWorldPosition(new Vector3()).y - 2);
        return -camera.getWorldDirection(way).y;
      };
      expect(downAt('over', 0)).toBeLessThan(0.2);
      expect(downAt('over', 0.95)).toBeGreaterThan(0.8);
      expect(downAt('air', 0.5)).toBeGreaterThan(0.75);
    }
  });

  it('ends feet first over the yard, which is in the picture, and does not touch it', () => {
    for (const { 1: slots } of builds.slice(0, content.builds.size)) {
      const scene = sceneFor(slots);
      show(scene, 'under', 0.999);
      const { nodes } = scene.rider.mech.rig;
      const at = (node: Object3D): Vector3 => node.getWorldPosition(new Vector3());
      expect(at(nodes.head).y).toBeGreaterThan(at(nodes.leftFoot).y + 5);
      const yard = -aboveAt(cues.end - 1, cues);
      expect(Math.min(at(nodes.leftFoot).y, at(nodes.rightFoot).y)).toBeGreaterThan(yard + 1);
      const { x, y } = seen(new Vector3(0, yard, FALL_AT));
      expect(Math.max(Math.abs(x), Math.abs(y))).toBeLessThan(1);
    }
  });
});

describe('what an odd launch has', () => {
  it.each([null, ...QUIRKS])('can be posed at any moment, from either side: %s', (quirk) => {
    for (const side of [1, -1] as const) {
      const scene = sceneFor(start, quirk, side);
      for (const shot of SHOTS) for (const share of [0, 0.4, 0.99]) show(scene, shot, share);
    }
  });
});

describe('a still picture', () => {
  it('is the same whenever it is drawn', () => {
    const scene = sceneFor(start);
    const { name, ms } = stillAt(cues.shots.brace.from, cues);
    const places = (): number[] => {
      const list: number[] = [];
      scene.rider.root.traverse((node) => {
        if (node instanceof Mesh) list.push(...node.matrixWorld.elements);
      });
      return list;
    };
    scene.pose({ shot: name, ms, dt: 0.4, still: true }, camera, tuning);
    const first = places();
    scene.pose({ shot: name, ms, dt: 0.4, still: true }, camera, tuning);
    expect(places()).toEqual(first);
  });
});
