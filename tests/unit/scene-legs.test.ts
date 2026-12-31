import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { createAct } from '../../src/models/act';
import { Mech } from '../../src/models/mech';
import { MechBody } from '../../src/stage/mechBody';
import { SILENCE } from '../../src/stage/mechNoise';
import type { StagedEnemy } from '../../src/stage/staging';
import { spaceOf } from '../../src/stage/fightStage';
import { wearOf } from '../../src/stage/wear';
import { arrived, book, content, LEGS, stageScene } from './sceneStage';

/** What a scripted scene has of a mech's legs while it plays, and what they do as the fight takes them back. */

const FRAME = 1 / 60;
const flies = (legs: string): boolean =>
  wearOf({ ...content.builds.get('start')!.slots, legs }, content).body.under === undefined;

describe('the legs of a mech that a scene has', () => {
  it.each(LEGS)('%s stand on the floor in it, unheard, and go on from there', (legs) => {
    const world = arrived(7, 0, 'start', legs);
    // It walks out of this one.
    const { run, mech, draw, playTo } = stageScene(world, {
      scene: book.scenes.get('pod')!,
      seed: 2,
    });
    const { rig, under } = mech.shown!;
    const { flight } = rig.motion;
    playTo(1, () => {
      expect(flight.air).toBe(0);
      expect(mech.noise()).toMatchObject({ ...SILENCE, heavy: expect.any(Boolean) });
    });
    const joints = (): Vector3[] =>
      Object.values(rig.nodes).map((node) => node.getWorldPosition(new Vector3()));
    // Standing in play, for a moment, is as the scene left it.
    mech.release();
    run.dt = FRAME;
    let last = joints();
    let air = 0;
    let furthest = 0;
    for (let i = 0; i < 60; i++) {
      draw(false);
      const now = joints();
      now.forEach((at, k) => (furthest = Math.max(furthest, at.distanceTo(last[k]!))));
      last = now;
      expect(flight.air).toBeGreaterThanOrEqual(air);
      expect(flight.air - air).toBeLessThan(0.25);
      air = flight.air;
    }
    // In pixels of the room, in a frame: nothing jumps as it lifts off.
    expect(furthest, legs).toBeLessThan(3);
    if (flies(legs)) expect(air).toBeGreaterThan(0.9);
    else expect(air).toBe(0);
    expect(under === null).toBe(flies(legs));
    if (flies(legs)) expect(mech.noise().rush).toBeGreaterThan(0);
    // The steps it took out of the pod are not heard late.
    expect(mech.noise().steps).toBe(0);
  });

  it('gives each kind something to stand on, the left of it first', () => {
    for (const legs of LEGS) {
      const world = arrived(7, 0, 'start', legs);
      const { mech, playTo } = stageScene(world, { scene: book.scenes.get('burn')!, seed: 2 });
      playTo(1);
      const { feet, rig } = mech.shown!;
      const at = feet.map((foot) => rig.root.worldToLocal(foot.getWorldPosition(new Vector3())));
      expect(at.length, legs).toBeGreaterThanOrEqual(2);
      expect(at[0]!.x, legs).toBeGreaterThan(0.3);
      expect(at[1]!.x, legs).toBeLessThan(-0.3);
      for (const { y } of at) expect(y, legs).toBeLessThan(1.4);
    }
  });
});

describe('the boss that is a mech, in a scene', () => {
  const tuning = defaultTuning();
  const space = spaceOf(tuning.stage);
  const { slots } = content.builds.get('paragon')!;
  const usual = {
    ...{ x: 10, z: 10, yaw: 0, aim: 0, rooted: false, crouch: 0, stance: 0 },
    flight: { tuning, space },
  };

  it('stands on its feet, and flies again once the scene lets it go', () => {
    const mech = new Mech(wearOf(slots, content), { shadow: false, decals: false });
    const body = new MechBody(mech);
    const { flight } = mech.rig.motion;
    body.land(usual);
    expect(flight.air).toBe(1);
    const staged = { act: createAct(), walks: false } as StagedEnemy;
    body.pose({ ...usual, flight: undefined, staged }, 0, FRAME, tuning.walk);
    expect(flight.air).toBe(0);
    let last = body.root.position.z;
    for (let i = 1; i < 60; i++) {
      body.pose(usual, i * FRAME, FRAME, tuning.walk);
      expect(Math.abs(body.root.position.z - last)).toBeLessThan(0.3);
      last = body.root.position.z;
    }
    expect(flight.air).toBeGreaterThan(0.9);
  });
});
