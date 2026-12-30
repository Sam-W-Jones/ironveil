import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { FRAME_IDS } from '../../src/data/modelIds';
import { FRAMES } from '../../src/models/frame';
import { createMotion, SIDES, type Motion, type Side } from '../../src/models/motion';
import { MechRig } from '../../src/models/rig';
import { Flightwork } from '../../src/stage/flightwork';
import { flightSettings } from '../../src/stage/flightSettings';
import { spaceOf } from '../../src/stage/fightStage';
import type { MarkLook } from '../../src/stage/marks';
import { seenAt } from '../../src/stage/space';
import { show } from './stages';
import { makeWorld } from './worlds';

/** Two legs in the air (plan, Phase 11): how they hang, what holds them up, and what that does to the floor. */

const DT = 1 / 60;
const scale = tuning.stage.modelScale;
const settings = flightSettings(tuning, scale, false);
const FULL = 40;

/** Flies for `seconds` at (vx, vz) model units a second, facing ahead. */
function fly(
  work: Flightwork,
  motion: Motion,
  vx: number,
  vz: number,
  seconds: number,
  { up = true, wounded = null as Side | null, seen = (): void => undefined } = {},
): void {
  for (let i = 0; i < seconds / DT; i++) {
    work.step(motion, vx, vz, 0, i * DT, DT, up, wounded, settings);
    seen();
  }
}

const aloft = (): { work: Flightwork; motion: Motion } => {
  const [work, motion] = [new Flightwork(), createMotion()];
  work.settle(motion, true, settings);
  return { work, motion };
};

describe('a mech on its thrusters', () => {
  it('hangs a little over where it stood, and drifts by no more than the tuning says', () => {
    const { work, motion } = aloft();
    const { flight } = motion;
    let [low, high] = [Infinity, -Infinity];
    fly(work, motion, 0, 0, 8, {
      seen: () => {
        low = Math.min(low, flight.rise);
        high = Math.max(high, flight.rise);
        expect(Math.hypot(flight.driftX, flight.driftZ)).toBeLessThan(settings.drift * 1.5);
      },
    });
    expect(flight.air).toBe(1);
    expect(low).toBeCloseTo(settings.rise - settings.bob, 1);
    expect(high).toBeCloseTo(settings.rise + settings.bob, 1);
  });

  it('tips into a move late, goes a little past, and rocks back the other way as it stops', () => {
    const { work, motion } = aloft();
    fly(work, motion, 0, FULL, DT);
    expect(motion.leanForward).toBeLessThan(settings.lean * 0.1);
    let most = 0;
    fly(work, motion, 0, FULL, 2, {
      seen: () => (most = Math.max(most, motion.leanForward)),
    });
    expect(most).toBeGreaterThan(settings.lean * 1.05);
    expect(motion.leanForward).toBeCloseTo(settings.lean, 2);
    let least = 0;
    fly(work, motion, 0, 0, 1, {
      seen: () => (least = Math.min(least, motion.leanForward)),
    });
    expect(least).toBeLessThan(-settings.lean * 0.05);
  });

  it('trails its legs behind it, after its body, and swings them through as it turns back', () => {
    const { work, motion } = aloft();
    const { left, right } = motion.flight.legs;
    fly(work, motion, 0, FULL, 0.1);
    // A share of the way: the body is ahead of the legs.
    expect(motion.leanForward / settings.lean).toBeGreaterThan(-right.ahead / settings.trail);
    fly(work, motion, 0, FULL, 2);
    expect(left.ahead).toBeLessThan(-settings.trail * 0.7);
    expect(right.ahead).toBeLessThan(-settings.trail * 0.7);
    // The two are never in step.
    expect(Math.abs(left.ahead - right.ahead)).toBeGreaterThan(0.05);
    fly(work, motion, 0, -FULL, 2);
    expect(right.ahead).toBeGreaterThan(settings.trail * 0.7);
  });

  it('pushes hardest as it sets off, and the other way as it stops', () => {
    const { work, motion } = aloft();
    fly(work, motion, 0, FULL, DT);
    const off = work.pushZ;
    fly(work, motion, 0, FULL, 2);
    expect(work.pushZ).toBeGreaterThan(0);
    expect(off).toBeGreaterThan(work.pushZ * 1.5);
    fly(work, motion, 0, 0, DT);
    expect(work.pushZ).toBeLessThan(0);
  });

  it('sinks and tips to the side that is out, whose leg hangs dead', () => {
    const { work, motion } = aloft();
    fly(work, motion, 0, 0, 3, { wounded: 'right' });
    const { flight } = motion;
    expect(flight.rise).toBeLessThan(settings.rise * 0.75);
    expect(motion.leanSide).toBeLessThan(-0.1);
    expect([flight.legs.left.dead, flight.legs.right.dead]).toEqual([0, expect.closeTo(1, 2)]);
    fly(work, motion, 0, 0, 3);
    expect(flight.legs.right.dead).toBeCloseTo(0, 2);
  });

  it('comes down onto its feet when it is not to be in the air', () => {
    const { work, motion } = aloft();
    fly(work, motion, 0, 0, 3, { up: false });
    expect(motion.flight.air).toBe(0);
  });
});

describe('how two legs hang', () => {
  const at = new Vector3();
  const placeOf = (rig: MechRig, node: keyof MechRig['nodes']): Vector3 => {
    rig.root.updateMatrixWorld(true);
    return rig.nodes[node].getWorldPosition(at).clone();
  };
  /** How far up the screen a point `y` high and `z` nearer is, in model units. */
  const { sin, cos } = Math;
  const tilt = (tuning.stage.tiltDeg * Math.PI) / 180;
  const shown = ({ y, z }: Vector3): number => y * cos(tilt) - z * sin(tilt);

  const rigFor = (frame: (typeof FRAME_IDS)[number]): MechRig =>
    new MechRig({ core: frame, legs: frame, head: frame }, { decals: false });

  it.each(FRAME_IDS)('keeps the waist of the %s frame where the hitbox is', (frame) => {
    const rig = rigFor(frame);
    const stood = placeOf(rig, 'pelvis');
    const work = new Flightwork();
    work.settle(rig.motion, true, settings);
    for (const [vx, vz] of [
      [0, 0],
      [FULL, 0],
      [0, FULL],
      [0, -FULL],
    ]) {
      fly(work, rig.motion, vx!, vz!, 2);
      rig.pose(0);
      const now = placeOf(rig, 'pelvis');
      // In room pixels, on the screen: well inside the hitbox's own ring.
      expect(Math.abs(shown(now) - shown(stood)) * scale).toBeLessThan(9);
      expect(Math.abs(now.x - stood.x) * scale).toBeLessThan(3);
    }
  });

  it.each(FRAME_IDS)(
    'never lets the %s frame’s feet touch the floor or lock its knees',
    (frame) => {
      const rig = rigFor(frame);
      const { legs } = FRAMES[frame];
      const work = new Flightwork();
      work.settle(rig.motion, true, settings);
      const look = (): void => {
        rig.pose(0);
        for (const side of SIDES) {
          const hip = placeOf(rig, `${side}Thigh`);
          const ankle = placeOf(rig, `${side}Foot`);
          expect(ankle.y, side).toBeGreaterThan(legs.ankle * 0.9);
          expect(hip.distanceTo(ankle) / (legs.thigh + legs.shin), side).toBeLessThan(0.97);
        }
      };
      for (const [vx, vz] of [
        [0, 0],
        [FULL, 0],
        [0, FULL],
        [0, -FULL],
        [-FULL, 0],
      ]) {
        fly(work, rig.motion, vx!, vz!, 1.5, { seen: look });
      }
    },
  );

  it('hangs one foot lower than the other at rest', () => {
    const rig = rigFor('kestrel');
    const work = new Flightwork();
    work.settle(rig.motion, true, settings);
    rig.pose(0);
    const [left, right] = [placeOf(rig, 'leftFoot'), placeOf(rig, 'rightFoot')];
    expect(left.y - right.y).toBeGreaterThan(0.3);
  });
});

describe('what thrusters do on the stage', () => {
  /** Plays a mech on `legs` and notes every flame and every light on the floor of its last frame. */
  function flown(legs: string, input: Parameters<ReturnType<typeof show>['play']>[1] = {}) {
    const world = makeWorld(1, 0);
    world.player.build.legs = legs;
    // Nothing on its back, so that every flame is the legs' own.
    world.player.build.back = null;
    const stage = show(world);
    stage.play(60, input);
    const { marks } = stage;
    const flames: number[] = [];
    const lights: number[] = [];
    const { jet, light } = marks;
    marks.jet = (from, way, length, width, look: MarkLook, share) => {
      if (look.light) flames.push(length);
      jet.call(marks, from, way, length, width, look, share);
    };
    marks.light = (x, y, radius, look, share) => {
      lights.push(radius);
      light.call(marks, x, y, radius, look, share);
    };
    stage.play(1, input);
    return { stage, flames, lights };
  }

  it('light a pair of legs and the floor under each foot, and burn longer the harder they push', () => {
    for (const legs of ['biped-legs', 'sprint-legs', 'hover-legs']) {
      const rest = flown(legs);
      const run = flown(legs, { moveX: 1 });
      expect(rest.flames.length, legs).toBeGreaterThan(3);
      expect(rest.lights, legs).toHaveLength(2);
      expect(Math.max(...run.flames), legs).toBeGreaterThan(Math.max(...rest.flames) * 1.3);
      expect(run.stage.mech.noise().rush, legs).toBeGreaterThan(rest.stage.mech.noise().rush);
      expect(rest.stage.mech.noise().rush, legs).toBeGreaterThan(0.1);
    }
  });

  it('throw no light at all from legs that burn nothing', () => {
    const { flames, lights, stage } = flown('slip-legs', { moveX: 1 });
    expect([flames, lights]).toEqual([[], []]);
    expect(stage.mech.noise().rush).toBeGreaterThan(0);
  });

  it('burn on one side only while the legs are offline', () => {
    const world = makeWorld(1, 0);
    world.player.armour.offline.legs = true;
    // Over a few seconds, since what is out still coughs now and then.
    const over = (shown: ReturnType<typeof show>): number => {
      let sum = 0;
      shown.play(60);
      for (let i = 0; i < 240; i++) {
        shown.play(1);
        sum += shown.mech.noise().rush;
      }
      return sum;
    };
    expect(over(show(world))).toBeLessThan(over(show(makeWorld(1, 0))) * 0.75);
  });

  it('are out behind the refit bay, where it stands on its feet, and lift it as the bay closes', () => {
    const world = makeWorld(1, 0);
    const stage = show(world);
    world.refit = { salvageId: 0, selected: 'core', closing: null } as never;
    stage.draw();
    const { noise } = stage.mech;
    expect(noise.call(stage.mech).rush).toBe(0);
    world.refit = null;
    stage.play(60);
    expect(stage.mech.noise().rush).toBeGreaterThan(0.1);
  });

  it('hold it over the spot where it would stand, so that what is raised is still seen where the simulation has it', () => {
    const space = spaceOf(tuning.stage);
    const world = makeWorld(1, 0);
    const stage = show(world);
    /** Where a point `height` up in the mech is seen, against the middle of its hitbox. */
    const above = (height: number): number => {
      const { x, y, z } = stage.mech.root.children[0]!.position;
      return seenAt(space, { x, y: y + height, z }).y - world.player.y;
    };
    stage.play(120, { moveY: 1 });
    const flying = above(space.plane + tuning.flight.risePx);
    world.refit = { salvageId: 0, selected: 'core', closing: null } as never;
    for (let i = 0; i < 240; i++) stage.draw();
    const standing = above(space.plane);
    expect(standing).toBeCloseTo(0, 6);
    expect(flying).toBeCloseTo(standing, 1);
  });

  it('are not there under legs that stand on the floor', () => {
    for (const legs of ['quad-legs', 'siege-legs', 'crawler-legs']) {
      const { flames, stage } = flown(legs, { moveX: 1 });
      expect(flames, legs).toEqual([]);
      expect(stage.mech.noise().rush, legs).toBe(0);
    }
  });
});
