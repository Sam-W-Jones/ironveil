import { Quaternion, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { scenesOf } from '../../src/data/sceneContent';
import { placeOutlet } from '../../src/models/part';
import { putPart, type Build, type SlotName } from '../../src/sim/build';
import { stanceOnLegs } from '../../src/stage/scenes/begin';
import { arrived, book, content, lowestOf, stageScene } from './sceneStage';

/** The landings with arms on the neck and the back, blades, and back parts in a hand's place. */

const BUILDS: Record<string, Partial<Build>> = {
  'four guns': {
    ...{ core: 'open-frame', leftArm: 'charge-lance', rightArm: 'rotary-cannon' },
    ...{ head: 'autocannon', back: 'siege-mortar' },
  },
  'three back parts': {
    ...{ core: 'unison-frame', leftArm: 'rip-saw', rightArm: 'vector-jets' },
    ...{ head: 'razor-fins', back: 'opposite-number', legs: 'hover-legs' },
  },
  blades: { leftArm: 'arc-blade', rightArm: 'shock-maul', legs: 'fold-legs' },
  weights: { leftArm: 'wrecking-ball', rightArm: 'pile-driver', legs: 'weightless' },
  strange: {
    ...{ core: 'held-breath', leftArm: 'borrowed-hand', rightArm: 'bulwark-shield' },
    ...{ head: 'intake', back: 'exchange', legs: 'siege-legs' },
  },
};

describe.each(Object.entries(BUILDS))('a landing with %s', (_, build) => {
  it.each(scenesOf(book, 'landing').map((scene) => [scene.id, scene] as const))(
    'has all of the mech over the floor, and lets it go as it stands: %s',
    (_id, scene) => {
      const world = arrived(12, 0, 'start');
      for (const [slot, id] of Object.entries(build))
        putPart(world.player.build, slot as SlotName, id);
      const stands = stanceOnLegs(world.player.build, content);
      if (scene.unfit.some((stance) => stance === stands)) return;
      const { run, mech, playTo } = stageScene(world, { scene, seed: 9 });
      let landed = false;
      // One that goes up on its thrusters before the scene is over stands until then.
      let stood = Infinity;
      playTo(
        1,
        () => {
          if (run.mech!.hidden) return;
          const low = lowestOf(mech, world);
          // One that rolls over a great gun may press its stock into the floor for a moment.
          const dip = run.mech!.pitch === 0 ? -1 : -1.4;
          expect(low, `at ${run.share.toFixed(2)}`).toBeGreaterThan(dip);
          if (low < 1) landed = true;
          if (!run.mech!.flies) stood = low;
        },
        1 / 12,
      );
      expect(landed).toBe(true);
      expect(stood).toBeLessThan(1);
    },
  );
});

describe('a weapon under a planted hand', () => {
  const landing = scenesOf(book, 'landing').find(({ id }) => id === 'hard-drop')!;

  it.each(['shock-maul', 'pile-driver', 'arc-blade', 'charge-lance', 'autocannon'])(
    'lies the same way from frame to frame, though it would hang straight down: %s',
    (id) => {
      const world = arrived(12, 0, 'start');
      putPart(world.player.build, 'rightArm', id);
      const { run, mech, playTo } = stageScene(world, { scene: landing, seed: 9 });
      const [was, now] = [new Quaternion(), new Quaternion()];
      let most = 0;
      playTo(
        1,
        () => {
          const { parts, rig } = mech.shown!;
          rig.root.updateMatrixWorld(true);
          parts.right!.root.getWorldQuaternion(now);
          // From just after it has come down until it stands.
          if (run.share > 0.25) most = Math.max(most, was.angleTo(now));
          was.copy(now);
        },
        1 / 60,
      );
      expect(most).toBeLessThan(0.5);
    },
  );
});

describe('a pack that burns to land on', () => {
  it.each(['rush-pack', 'vector-jets', 'missile-rack'])(
    'blows behind the mech, not up off its back, as it leaps from a wall: %s',
    (back) => {
      const scene = scenesOf(book, 'landing').find(({ id }) => id === 'kick-off')!;
      const world = arrived(12, 0, 'start');
      putPart(world.player.build, 'back', back);
      const { run, mech, marks, playTo } = stageScene(world, { scene, seed: 9 });
      const jets: { from: Vector3; way: Vector3; long: number }[] = [];
      vi.spyOn(marks, 'jet').mockImplementation((from, way, long) => {
        jets.push({ from: from.clone(), way: way.clone(), long });
      });
      const [at, way] = [new Vector3(), new Vector3()];
      let seen = 0;
      playTo(0.42, () => {
        for (const nozzle of mech.shown!.packs.flatMap(({ nozzles }) => nozzles)) {
          placeOutlet(nozzle, at, way);
          for (const jet of jets) {
            if (jet.long < 20 || jet.from.distanceTo(at) > 0.01) continue;
            seen++;
            expect(jet.way.y, `at ${run.share.toFixed(2)}`).toBeLessThan(0.25);
          }
        }
        jets.length = 0;
      });
      expect(seen).toBeGreaterThan(0);
    },
  );
});
