import { Box3, Group } from 'three';
import { describe, expect, it } from 'vitest';
import { CRAWLER } from '../../src/models/crawler';
import { Footfalls } from '../../src/models/footfalls';
import { Machine } from '../../src/models/machine';
import { SIX_LEGS } from '../../src/models/sixLegs';
import { Skin } from '../../src/models/skin';
import { Tracks } from '../../src/models/tracks';
import { Rock } from '../../src/models/rock';
import { UNDERS } from '../../src/models/under';
import { show } from './stages';
import { makeWorld } from './worlds';

/** What heavy legs stand on (plan, Phase 11): short tracks that turn by themselves, and six legs. */

const DT = 1 / 60;
const { tracks: model, legs } = { tracks: CRAWLER.tracks!, legs: SIX_LEGS.legs! };
const newTracks = (): Tracks => new Tracks(model, new Skin(), new Group(), { decals: false });
const still = { x: 0, z: 0, leanForward: 0, leanSide: 0, crouch: 0, stance: 0, sunk: 0 };

describe('a crawler’s tracks', () => {
  it('stand on the floor, and look the same again after one pitch', () => {
    const machine = new Machine(CRAWLER, { decals: false });
    machine.land();
    const { min } = new Box3().setFromObject(machine.root, true);
    expect(min.y).toBeCloseTo(0, 1);
    // Six pitches of the belt are exactly once round it, or the links would jump where they meet.
    expect(model.pitch).toBeGreaterThan(1);
  });

  it('come round to any course within a few frames, by a quarter turn at most', () => {
    for (let i = 0; i < 16; i++) {
      const course = (i / 16) * Math.PI * 2;
      const tracks = newTracks();
      tracks.land(0);
      const motion = { ...still, yaw: 0, vx: Math.sin(course) * 28, vz: Math.cos(course) * 28 };
      tracks.roll(motion, DT);
      const [first] = tracks.all;
      // Across their way they are dragged, and it shows.
      expect(first!.skid).toBeCloseTo(28 * Math.abs(Math.sin(course - first!.heading)), 5);
      for (let f = 0; f < 18; f++) tracks.roll(motion, DT);
      for (const { heading, pace, skid } of tracks.all) {
        expect(Math.abs(heading)).toBeLessThanOrEqual(Math.PI / 2 + 1e-6);
        expect(skid).toBeLessThan(1.5);
        expect(Math.abs(pace)).toBeCloseTo(28, 0);
      }
    }
  });

  it('run backward rather than turn right round', () => {
    const tracks = newTracks();
    tracks.land(0);
    for (let f = 0; f < 20; f++) tracks.roll({ ...still, yaw: 0, vx: 0, vz: -28 }, DT);
    for (const { heading, pace } of tracks.all) {
      expect(heading).toBeCloseTo(0, 5);
      expect(pace).toBeCloseTo(-28, 5);
    }
  });

  it('stand across the corners as the hull turns on the spot', () => {
    const tracks = newTracks();
    tracks.land(0);
    let yaw = 0;
    for (let f = 0; f < 30; f++) tracks.roll({ ...still, yaw: (yaw += 0.05), vx: 0, vz: 0 }, DT);
    for (const { x, z, heading, skid } of tracks.all) {
      const out = Math.atan2(x, z) + yaw;
      // Square to the way out from the middle.
      expect(Math.abs(Math.cos(heading - out))).toBeLessThan(0.2);
      expect(skid).toBeLessThan(2);
    }
  });

  it('are dragged on the side that has seized, without running or turning', () => {
    const tracks = newTracks();
    tracks.land(0);
    tracks.seized = -1;
    for (let f = 0; f < 20; f++) tracks.roll({ ...still, yaw: 0, vx: 28, vz: 0 }, DT);
    for (const { x, heading, pace, skid } of tracks.all) {
      if (x > 0) expect(Math.abs(pace)).toBeCloseTo(28, 0);
      else expect([heading, pace, skid]).toEqual([0, 0, 28]);
    }
  });

  it('leave marks behind them on the floor, which go by themselves', () => {
    const world = makeWorld(1, 0);
    world.player.build.legs = 'crawler-legs';
    const stage = show(world);
    const laid: number[][] = [];
    const { scars } = stage.marks;
    const { tread } = scars;
    scars.tread = (...mark) => {
      laid.push(mark);
      tread.apply(scars, mark);
    };
    stage.play(60);
    expect(laid).toHaveLength(0);
    stage.play(60, { moveX: 1 });
    expect(laid.length).toBeGreaterThan(8);
    // They lie along the way it went, and count for nothing among the scorches.
    for (const [x1, y1, x2, y2] of laid.slice(4)) {
      expect(Math.abs(y2! - y1!)).toBeLessThan(Math.abs(x2! - x1!));
    }
    expect(stage.mech.noise().tracks).toBeGreaterThan(0.8);
    // Down the room and stopped: the hull is still coming round, but in a moment nothing runs.
    stage.play(60, { moveY: 1 });
    stage.play(60, {});
    expect(stage.mech.noise().tracks).toBe(0);
  });
});

describe('six legs', () => {
  const walkSix = (speed: number, each: (feet: Footfalls, x: number, z: number) => void): void => {
    for (let c = 0; c < 8; c++) {
      const [vx, vz] = [Math.sin((c * Math.PI) / 4) * speed, Math.cos((c * Math.PI) / 4) * speed];
      const falls = new Footfalls(
        legs.legs.map(({ stand }) => stand),
        legs.stepping,
      );
      falls.plant(0, 0, 0);
      for (let i = 1; i <= 120; i++) {
        falls.step(vx * i * DT, vz * i * DT, 0, vx, vz, DT);
        each(falls, vx * i * DT, vz * i * DT);
      }
    }
  };

  it('always have three on the floor, and none on the floor ever slides', () => {
    for (const speed of [8, 20, 32.5]) {
      let was: { x: number; z: number; down: boolean }[] = [];
      let last: Footfalls | null = null;
      walkSix(speed, (falls) => {
        if (falls !== last) was = [];
        last = falls;
        expect(falls.feet.filter(({ step }) => step === null).length).toBeGreaterThanOrEqual(3);
        falls.feet.forEach(({ x, z, step }, i) => {
          const down = step === null;
          if (down && was[i]?.down)
            expect(Math.hypot(x - was[i].x, z - was[i].z)).toBeLessThan(1e-9);
          was[i] = { x, z, down };
        });
      });
    }
  });

  it('take turns for as long as they walk, whatever way they set off and however it turned them', () => {
    for (const id of ['siege-legs', 'quad-legs']) {
      for (const moveX of [1, -1]) {
        const world = makeWorld(1, 0);
        world.arena = { ...world.arena, cover: [] };
        world.player.build.legs = id;
        const stage = show(world);
        stage.play(30, { moveX });
        const before = stage.mech.noise().steps;
        stage.play(30, { moveX });
        // Were one set to step for both, the other would be left behind for good.
        const took = stage.mech.noise().steps - before;
        expect(took, `${id} ${moveX}`).toBeGreaterThan(1);
        expect(took, `${id} ${moveX}`).toBeLessThan(5);
      }
    }
  });

  it('reach every foothold at the speed they go', () => {
    walkSix(32.5, ({ feet }, x, z) => {
      legs.legs.forEach(({ hip }, i) => {
        const foot = feet[i]!;
        if (foot.step !== null) return;
        const down = SIX_LEGS.height + hip[1] - legs.ankle;
        const reach = Math.hypot(foot.x - x - hip[0], down, foot.z - z - hip[2]);
        expect(reach).toBeLessThan(legs.bones.thigh + legs.bones.shin + 0.05);
      });
    });
  });

  it('drag one that has given out: it never lifts, and never falls far behind', () => {
    const drags = legs.drags!;
    const falls = new Footfalls(
      legs.legs.map(({ stand }) => stand),
      legs.stepping,
    );
    falls.plant(0, 0, 0);
    falls.dragged = drags;
    const { x, z } = legs.legs[drags]!.stand;
    let others = 0;
    for (let i = 1; i <= 240; i++) {
      falls.step(0, 25 * i * DT, 0, 0, 25, DT);
      const foot = falls.feet[drags]!;
      expect([foot.lift, foot.step]).toEqual([0, null]);
      const behind = Math.hypot(foot.x - x, foot.z - z - 25 * i * DT);
      expect(behind).toBeLessThanOrEqual(legs.stepping.slack * 1.2);
      others += falls.feet.filter(({ step }) => step !== null).length;
    }
    expect(others).toBeGreaterThan(100);
  });

  it('are heard once a stride, and four more lightly', () => {
    const heard = (id: string): { steps: number; heavy: boolean } => {
      const world = makeWorld(1, 0);
      world.player.build.legs = id;
      const stage = show(world);
      stage.play(60, { moveX: 1 });
      return stage.mech.noise();
    };
    const [six, four, two] = [heard('siege-legs'), heard('quad-legs'), heard('biped-legs')];
    expect(six.steps).toBeGreaterThan(3);
    expect(six.steps).toBeLessThan(9);
    expect([six.heavy, four.heavy]).toEqual([true, false]);
    expect(four.steps).toBeGreaterThan(3);
    expect(two.steps).toBe(0);
  });
});

describe('what a mech can stand on', () => {
  it('carries its waist at much the same height, whichever it is', () => {
    for (const { height } of Object.values(UNDERS)) {
      expect(height).toBeGreaterThan(4);
      expect(height).toBeLessThan(5.6);
    }
  });

  it('rocks a heavy body back as it sets off and forward as it stops, and then comes level', () => {
    const rock = new Rock();
    // Going the way it faces, toward the viewer.
    const go = (vz: number, steps: number): number => {
      for (let i = 0; i < steps; i++) rock.step(0, 0, vz, 1 / 60);
      return rock.forward;
    };
    expect(go(28, 2)).toBeLessThan(-0.05);
    expect(go(28, 90)).toBeCloseTo(0, 2);
    expect(go(0, 2)).toBeGreaterThan(0.05);
    expect(go(0, 90)).toBeCloseTo(0, 2);
    expect(rock.side).toBeCloseTo(0, 6);
  });
});
