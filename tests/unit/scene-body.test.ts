import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { createAct } from '../../src/models/act';
import { createBodyMotion } from '../../src/models/bodyMotion';
import { Mech } from '../../src/models/mech';
import { SIDES, type Side } from '../../src/models/motion';
import { placeOutlet } from '../../src/models/part';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { step, type World } from '../../src/sim/world';
import { spaceOf } from '../../src/stage/fightStage';
import { turnBetween } from '../../src/stage/footwork';
import { ARM_OF } from '../../src/stage/mechArms';
import { MechBody } from '../../src/stage/mechBody';
import type { StagedEnemy } from '../../src/stage/staging';
import { yawOf } from '../../src/stage/space';
import { wearOf } from '../../src/stage/wear';
import { arrived, book, content, LEGS, stageScene } from './sceneStage';
import { show } from './stages';

/** A scene poses a mech exactly: what throws its body about in a fight is still while one plays, and starts again from rest (plan, Phase 11, 1 and 6). */

const FRAME = 1 / 60;
const RADIANS = Math.PI / 180;
const at = new Vector3();
const way = new Vector3();

/** Every joint of a mech, what its hands and shoulders carry, and where its barrels end. */
function pointsOf(mech: Mech): Vector3[] {
  const { rig, parts } = mech;
  rig.root.updateMatrixWorld(true);
  const joints = [...Object.values(rig.nodes), ...Object.values(rig.mounts), ...mech.feet];
  const ends = SIDES.flatMap((side) => parts[side]?.muzzles ?? []).map((muzzle) => {
    placeOutlet(muzzle, at, way);
    return at.clone();
  });
  return [...joints.map((node) => node.getWorldPosition(new Vector3())), ...ends];
}

/** How far all of a mech leans, the most of its joints. */
const leanOf = ({ rig }: Mech): number => {
  const { tipForward, tipSide, bendForward, bendSide, hullForward, hullSide } = rig.motion.body;
  return Math.max(
    ...[tipForward, tipSide, bendForward, bendSide, hullForward, hullSide].map(Math.abs),
  );
};

/** A mech in the thick of it, and then a landing that has it: as it is let go again. */
function throughScene(legs: string, seen: (mech: Mech) => void = () => undefined) {
  const world = arrived(7, 0, 'start', legs);
  world.invulnerable = true;
  const fight = show(world);
  const { player } = world;
  const aimAt = { x: player.x + 200, y: player.y - 60 };
  fight.play(24, { moveX: 1, fire: true, aimAt });
  fight.play(20, { moveX: -1, moveY: 1, fire: true, aimAt });
  // It is hit, and in the middle of a dash.
  fight.play(1, { moveX: -1, fire: true, dash: true, aimAt });
  fight.play(3, { moveX: -1, fire: true, aimAt });
  player.armour.sinceHit = 0;
  expect(leanOf(fight.mech.shown!)).toBeGreaterThan(5 * RADIANS);
  const scene = stageScene(world, { scene: book.scenes.get('hard-drop')!, seed: 2 }, fight);
  const mech = scene.mech.shown!;
  seen(mech);
  scene.playTo(1, () => seen(mech));
  scene.mech.release();
  scene.run.dt = FRAME;
  const play = (steps: number, input: Partial<PlayerInput>, each: () => void): void => {
    for (let i = 0; i < steps; i++) {
      step(world, { ...NO_INPUT, aimAt, ...input });
      scene.draw(false);
      each();
    }
  };
  return { ...scene, world, shown: mech, play };
}

/** The way the last shot of an arm went, as a turn of the stage. */
const shotOf = ({ tuning, player }: World, side: Side): number =>
  yawOf(spaceOf(tuning.stage), player.weapon.guns[ARM_OF[side]].shotAngle);

describe('the body of a mech that a scene has', () => {
  it.each(LEGS)('on %s is still while it plays, whatever it was doing', (legs) => {
    const still = createBodyMotion();
    throughScene(legs, ({ rig, under }) => {
      // Nor does what it stands on rock.
      expect(under?.motion.leanForward ?? 0).toBeCloseTo(
        (rig.motion.act?.hips.nod ?? 0) * RADIANS * (under ? 1 : 0),
        9,
      );
      expect(rig.motion.body).toEqual(still);
      expect(rig.motion.look).toBe(0);
      expect(rig.motion.flight.legs.left).toMatchObject({ throwAhead: 0, throwAcross: 0, tuck: 0 });
    });
  });

  it.each(LEGS)('on %s is let go without a kick, and nothing of it jumps', (legs) => {
    const { world, shown, draw, play } = throughScene(legs);
    let last = pointsOf(shown);
    let furthest = 0;
    let most = 0;
    const look = (): void => {
      const now = pointsOf(shown);
      now.forEach((point, i) => (furthest = Math.max(furthest, point.distanceTo(last[i]!))));
      last = now;
      most = Math.max(most, leanOf(shown));
    };
    // A frame may come before the simulation has gone on: it still holds how fast the mech was.
    const { player } = world;
    expect(Math.hypot(player.x - player.prevX, player.y - player.prevY)).toBeGreaterThan(1);
    draw(false);
    look();
    // Then it stands: neither the end of its dash nor a glide is what this is about.
    Object.assign(player, { vx: 0, vy: 0 });
    player.dash.age = null;
    play(18, {}, look);
    expect(most).toBeLessThan(RADIANS);
    // After a third of a second it shifts its weight, as it does whenever it stands.
    play(40, {}, look);
    // In pixels of the room, in a frame: a mech is some sixty tall.
    expect(furthest).toBeLessThan(3);
  });

  it.each(LEGS)(
    'on %s throws itself about again after it, and points its gun as it fires',
    (legs) => {
      const { world, shown, play } = throughScene(legs);
      let most = 0;
      let checked = 0;
      let off = 0;
      const was = { ...world.tally.armShots };
      play(40, { moveX: 1, fire: true }, () => {
        most = Math.max(most, leanOf(shown));
        shown.rig.root.updateMatrixWorld(true);
        for (const side of SIDES) {
          const muzzle = shown.parts[side]?.muzzles[0];
          const slot = ARM_OF[side];
          const fired = world.tally.armShots[slot] > was[slot];
          was[slot] = world.tally.armShots[slot];
          if (!fired || !muzzle || !shown.holds(side)) continue;
          checked += 1;
          placeOutlet(muzzle, at, way);
          off = Math.max(off, Math.abs(turnBetween(shotOf(world, side), Math.atan2(way.x, way.z))));
        }
      });
      expect(checked).toBeGreaterThan(2);
      expect(off).toBeLessThan(RADIANS);
      expect(most).toBeGreaterThan(5 * RADIANS);
    },
  );
});

describe('a mech that something else has stood still', () => {
  it.each(LEGS)('on %s starts from rest after the refit bay, and does not brake', (legs) => {
    /** How far it leans once it stands, on its feet or off them, with a visit to the bay or without. */
    const leans = (visits: boolean): number => {
      const world = arrived(7, 0, 'start', legs);
      const fight = show(world);
      fight.play(30, { moveX: 1 });
      if (visits) fight.mech.settle();
      Object.assign(world.player, { vx: 0, vy: 0 });
      let most = 0;
      for (let i = 0; i < 15; i++) {
        fight.play(1);
        const mech = fight.mech.shown!;
        const { rig, under } = mech;
        const { leanForward, leanSide } = under?.motion ?? rig.motion;
        most = Math.max(most, leanOf(mech), Math.abs(leanForward), Math.abs(leanSide));
      }
      return most;
    };
    expect(leans(false)).toBeGreaterThan(8 * RADIANS);
    // Six legs still step round to their aim, and sway over that.
    expect(leans(true)).toBeLessThan((legs.startsWith('siege') ? 4 : 1) * RADIANS);
  });
});

describe('the body of the boss that is a mech', () => {
  const tuning = defaultTuning();
  const { slots } = content.builds.get('paragon')!;
  const flight = { tuning, space: spaceOf(tuning.stage) };
  const usual = {
    ...{ x: 10, z: 10, yaw: 0, aim: 0, rooted: false, crouch: 0, stance: 0 },
    flight,
  };

  it.each([true, false])(
    'is still in a scene, where it walks (%s) or not, and after it',
    (walks) => {
      const mech = new Mech(wearOf(slots, content), { shadow: false, decals: false });
      const body = new MechBody(mech);
      const { motion } = mech.rig;
      body.land(usual);
      let time = 0;
      const pose = (it: Parameters<MechBody['pose']>[0]): void =>
        body.pose(it, (time += FRAME), FRAME, tuning.walk);
      for (let i = 0; i < 20; i++) pose({ ...usual, x: 10 + i * 0.6 });
      body.kick(0.4);
      expect(leanOf(mech)).toBeGreaterThan(5 * RADIANS);
      const staged = { act: createAct(), walks } as StagedEnemy;
      // The scene has it somewhere else than the fight does.
      for (let i = 0; i < 20; i++) {
        pose({ ...usual, x: 30 + i * 0.1, flight: undefined, staged });
        expect(motion.body).toEqual(createBodyMotion());
      }
      let most = 0;
      for (let i = 0; i < 18; i++) {
        pose(usual);
        most = Math.max(most, leanOf(mech));
      }
      expect(most).toBeLessThan(RADIANS);
    },
  );
});
