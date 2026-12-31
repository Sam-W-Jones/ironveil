import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { Mech } from '../../src/models/mech';
import { SIDES } from '../../src/models/motion';
import { placeOutlet } from '../../src/models/part';
import type { Standing } from '../../src/stage/enemyBody';
import { spaceOf } from '../../src/stage/fightStage';
import { turnBetween } from '../../src/stage/footwork';
import { MechBody } from '../../src/stage/mechBody';
import { wearOf } from '../../src/stage/wear';
import { makeWorld } from './worlds';

/** The boss that is a mech goes about as yours does (plan, Phase 11, 6). */

const DT = 1 / 60;
const RADIANS = Math.PI / 180;
const flight = { tuning, space: spaceOf(tuning.stage) };

function boss() {
  const { content } = makeWorld(1, 0);
  const mech = new Mech(wearOf(content.builds.get('paragon')!.slots, content), {
    shadow: false,
    decals: false,
  });
  const body = new MechBody(mech);
  const at = { x: 0, z: 0, yaw: 0, aim: 0, rooted: false, crouch: 0, flight };
  body.land(at);
  let time = 0;
  /** Moves on, at (vx, vz) model units a second. */
  const go = (seconds: number, vx: number, vz: number, seen?: () => void): void => {
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      time += DT;
      at.x += vx * DT;
      at.z += vz * DT;
      body.pose(at satisfies Standing, time, DT, tuning.walk);
      seen?.();
    }
  };
  return { mech, body, at, go };
}

describe('the boss that is a mech', () => {
  it('leans into its way, all but lies down to turn back, and is thrown by its own shots', () => {
    const { mech, body, go } = boss();
    const { motion } = mech.rig;
    go(1, 0, 38);
    expect(motion.body.tipForward).toBeGreaterThan(15 * RADIANS);
    let back = 0;
    go(0.4, 0, -38, () => (back = Math.min(back, motion.body.tipForward)));
    expect(back).toBeLessThan(-45 * RADIANS);
    go(2, 0, 0);
    const still = motion.body.bendForward;
    body.kick(0.4);
    let thrown = 0;
    go(0.2, 0, 0, () => (thrown = Math.min(thrown, motion.body.bendForward - still)));
    expect(thrown).toBeLessThan(-3 * RADIANS);
  });

  it('points its weapons where it aims, however late its body is', () => {
    const { mech, at, go } = boss();
    const [spot, way] = [new Vector3(), new Vector3()];
    for (let i = 0; i < 20; i++) {
      at.aim += i % 2 ? 1.4 : -0.6;
      go(0.15, i % 3 ? 38 : -38, i % 2 ? 38 : 0, () => {
        mech.rig.root.updateMatrixWorld(true);
        for (const side of SIDES) {
          const muzzle = mech.parts[side]?.muzzles[0];
          if (!muzzle || !mech.holds(side)) continue;
          placeOutlet(muzzle, spot, way);
          const off = Math.abs(turnBetween(at.aim, Math.atan2(way.x, way.z)));
          expect(off).toBeLessThan(3 * RADIANS);
        }
      });
    }
  });

  it('is at ease again once it has gone down, and wherever it is set', () => {
    const { mech, body, at, go } = boss();
    const { motion } = mech.rig;
    go(0.4, 38, 0);
    const tip = (): number => Math.hypot(motion.body.tipForward, motion.body.tipSide);
    expect(tip()).toBeGreaterThan(5 * RADIANS);
    body.sag(1);
    expect(tip()).toBeCloseTo(0, 9);
    expect(motion.body.width).toBe(1);
    go(0.4, 38, 0);
    body.land({ ...at, x: 500 });
    expect(tip()).toBe(0);
    expect(motion.flight.legs.left.throwAhead).toBe(0);
  });
});
