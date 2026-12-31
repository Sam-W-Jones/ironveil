import { describe, expect, it } from 'vitest';
import { runThatMeets } from '../../dev/bossRoom';
import { defaultTuning } from '../../src/config/tuning';
import { isHome } from '../../src/data/sceneContent';
import type { LookDef } from '../../src/data/sceneSchemas';
import { ModelRandom } from '../../src/models/random';
import { doorZones, zoneRect } from '../../src/sim/doors';
import { SIDES, type Side } from '../../src/sim/map';
import { createWorld, type World } from '../../src/sim/world';
import { shotsFor } from '../../src/stage/scenes/besideShot';
import { blockingOf, type Blocking, type Place } from '../../src/stage/scenes/blocking';
import { spotOf } from '../../src/stage/scenes/sceneRoom';
import { hidden } from '../../src/stage/scenes/sight';
import { atDoor } from '../../src/stage/scenes/ways';
import { arrived, book, content, placeIn, stageScene } from './sceneStage';

/** Which way a scene runs where the room has doors and bodies in it. */

const chosen = (id: string, place: Place, seed: number): Blocking => {
  const random = new ModelRandom(seed);
  return blockingOf(book.scenes.get(id)!, place, () => random.next());
};

describe('a mech that kicks off a wall', () => {
  it('has a wall there, and never an open door', () => {
    for (const sector of [0, 1, 2]) {
      for (let seed = 1; seed <= 12; seed++) {
        const place = placeIn(arrived(seed, sector));
        for (let way = 0; way < 4; way++) {
          const yaw = (way * Math.PI) / 2;
          const tried = chosen('kick-off', { ...place, yaw }, seed * 31 + way);
          expect(atDoor(place, tried), `sector ${sector}, seed ${seed}, way ${way}`).toBe(false);
        }
      }
    }
  });

  it('goes to one side of the door where every wall has one', () => {
    const world = arrived(1);
    const place = placeIn(world);
    const doors = SIDES.map((side) => ({
      side,
      rect: zoneRect(world.arena, side, world.tuning.run),
    }));
    const { x, y, w, h } = place.floor;
    // In the middle, with a door straight behind it whichever way it turns.
    const middle = { ...place, x: x + w / 2, y: y + h / 2, cover: [], doors };
    for (let seed = 1; seed <= 20; seed++) {
      const tried = chosen('kick-off', middle, seed);
      expect(atDoor(middle, tried)).toBe(false);
      expect(Math.abs(tried.aside)).toBeGreaterThan(3);
      // And it is at the wall there.
      const at = spotOf(middle, tried.forward, -tried.reach, tried.aside);
      const off = Math.min(at.x - x, x + w - at.x, at.y - y, y + h - at.y);
      expect(off / place.unit).toBeLessThan(6);
    }
  });
});

describe('the Gatekeeper', () => {
  const meets = (seed: number, walks: boolean): World =>
    runThatMeets(
      'gatekeeper',
      seed,
      (at) =>
        createWorld({
          ...{ seed: at, tuning: defaultTuning(), content, mode: 'run' },
          build: content.builds.get('start')!.slots,
        }),
      walks,
    );

  /** How far it stands from each wall, and from the door, as its entrance begins, in pixels. */
  function stands(world: World, seed: number) {
    const boss = world.enemies[0]!;
    const { run } = stageScene(world, { scene: book.scenes.get('gatekeeper-in')!, seed });
    const { x, y } = run.enemy(boss)!;
    const { floor } = world.arena;
    const walls: Record<Side, number> = {
      ...{ north: y - floor.y, south: floor.y + floor.h - y },
      ...{ west: x - floor.x, east: floor.x + floor.w - x },
    };
    const [door] = doorZones(world);
    const { rect } = door!;
    const { player } = world;
    return {
      ...{ walls, side: door!.side, wide: boss.def.radius },
      fromDoor: Math.hypot(rect.x + rect.w / 2 - x, rect.y + rect.h / 2 - y),
      fromYou: Math.hypot(player.x - x, player.y - y),
    };
  }

  it('is folded across the door you came in by, once you are clear of it', () => {
    for (const seed of [1, 20, 60]) {
      const { fromDoor, walls, side, fromYou, wide } = stands(meets(seed, true), seed);
      expect(fromDoor, `seed ${seed}`).toBeLessThan(60);
      expect(walls[side]).toBeLessThan(wide + 8);
      expect(fromYou).toBeGreaterThan(wide + 20);
    }
  });

  it('is folded against a wall with no door where you are still at that one', () => {
    for (const seed of [1, 20, 60]) {
      const world = meets(seed, true);
      const { rect } = doorZones(world)[0]!;
      const at = { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
      Object.assign(world.player, { ...at, prevX: at.x, prevY: at.y });
      const { walls, side, fromYou, wide } = stands(world, seed);
      const nearest = SIDES.reduce((a, b) => (walls[b] < walls[a] ? b : a));
      expect(nearest, `seed ${seed}`).not.toBe(side);
      expect(walls[nearest]).toBeLessThan(wide + 8);
      expect(fromYou).toBeGreaterThan(wide + 20);
    }
  });
});

describe('what a camera looks past', () => {
  const place = placeIn(arrived(1));
  const { x, y, w, h } = place.floor;
  const open = { ...place, x: x + w / 2, y: y + h / 2, cover: [] };
  const way = { ...chosen('skid', open, 1), mirrored: false, forward: 0, round: 0 };
  // From straight ahead of it, near the floor.
  const look: LookDef = { round: 0, over: 4, frame: 16, lens: 40, look: [0, 4, 0], tilt: 0 };
  const here = { ahead: 0, side: 0 };
  const feet = { ahead: 0, side: 0, up: 0 };
  const at = spotOf(open, 0, 11, 0);
  const between = { x: at.x - 6, y: at.y - 6, w: 12, h: 12 };

  it('is worse for a body than for a crate, and nothing in the open', () => {
    const [clear, crate, body] = [
      hidden(open, way, here, look, 0, feet, []),
      hidden({ ...open, cover: [between] }, way, here, look, 0, feet, []),
      hidden(open, way, here, look, 0, feet, [between]),
    ];
    expect(clear).toBe(0);
    expect(crate).toBeGreaterThan(0);
    expect(body).toBeGreaterThan(crate);
  });

  it('is at its worst from inside the very one it looks at', () => {
    const far = Math.hypot(8 / Math.tan((20 * Math.PI) / 180));
    expect(hidden(open, way, here, look, 0, feet, [], far - 6)).toBe(0);
    expect(hidden(open, way, here, look, 0, feet, [], far)).toBeGreaterThan(1);
  });
});

describe('a shot made otherwise for six legs', () => {
  it('has the anchor from the side of the hand that does it, and is the usual one on any others', () => {
    const scene = book.scenes.get('anchor')!;
    const place = placeIn(arrived(1));
    const way = chosen('anchor', place, 1);
    const roundsOn = (stance: Place['stance']): number[] =>
      shotsFor(scene, { ...place, stance }, way).flatMap((shot) =>
        isHome(shot) ? [] : [shot.from.round, shot.to?.round ?? shot.from.round],
      );
    const [usual, six] = [roundsOn('plain'), roundsOn('six')];
    expect(roundsOn('four')).toEqual(usual);
    expect(six.slice(0, 2).map(Math.sign)).toEqual(usual.slice(0, 2).map((at) => -Math.sign(at)));
  });
});
