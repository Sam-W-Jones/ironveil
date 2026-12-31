import { describe, expect, it } from 'vitest';
import { scenesOf } from '../../src/data/sceneContent';
import type { StanceKind } from '../../src/data/sceneSchemas';
import { ModelRandom } from '../../src/models/random';
import { yawOf } from '../../src/stage/space';
import { spaceOf } from '../../src/stage/fightStage';
import { stanceOnLegs } from '../../src/stage/scenes/begin';
import { blockingOf, faults, type Place } from '../../src/stage/scenes/blocking';
import { arrived, book, content, stageScene } from './sceneStage';

/** Where a scene puts its camera and its mech, so that nothing stands in the way of either. */

const landings = scenesOf(book, 'landing');

/** What the blocking knows of the room a run arrives in. */
function placeIn(seed: number, sector: number): Place {
  const { player, arena, tuning, content } = arrived(seed, sector);
  const space = spaceOf(tuning.stage);
  const home = { x: player.x, y: player.y, yaw: yawOf(space, player.aim) };
  const stance = stanceOnLegs(player.build, content);
  return {
    ...{ space, ...home, stance, unit: tuning.stage.modelScale },
    homes: { mech: home },
    floor: arena.floor,
    cover: arena.cover,
    holds: { left: true, right: true },
  };
}

describe('the way a landing goes', () => {
  it('keeps the walls and the cover out of the picture and out of the way, in every sector', () => {
    let bad = 0;
    for (const sector of [0, 1, 2]) {
      for (let seed = 1; seed <= 12; seed++) {
        const place = placeIn(seed, sector);
        for (const scene of landings) {
          const random = new ModelRandom(seed * 97);
          const chosen = blockingOf(scene, place, () => random.next());
          if (faults(scene, place, chosen) > 0) bad += 1;
        }
      }
    }
    // A room with cover on every side may leave nothing better than a corner in the way.
    expect(bad).toBeLessThanOrEqual(1);
  });

  it('gives the work to the arm with nothing in it to break, by mirroring it', () => {
    const handed = landings.filter(({ hand }) => hand);
    expect(handed.length).toBeGreaterThan(0);
    const place = placeIn(1, 0);
    for (const scene of handed) {
      for (const free of ['left', 'right'] as const) {
        const holds = { left: free !== 'left', right: free !== 'right' };
        for (let seed = 0; seed < 8; seed++) {
          const random = new ModelRandom(seed);
          const { mirrored } = blockingOf(scene, { ...place, holds }, () => random.next());
          expect(mirrored, `${scene.id}, ${free}`).toBe(scene.hand !== free);
        }
      }
    }
  });
});

describe('the stance of a mech', () => {
  it.each([
    ['biped-legs', 'plain'],
    ['hover-legs', 'floating'],
    ['quad-legs', 'four'],
  ] satisfies [string, StanceKind][])('with %s is %s', (legs, stance) => {
    const build = { ...content.builds.get('start')!.slots, legs };
    expect(stanceOnLegs(build, content)).toBe(stance);
  });
});

describe('what a landing leaves on the floor', () => {
  const left = (id: string, legs: string): number => {
    const scene = book.scenes.get(id)!;
    const { playTo, marks } = stageScene(arrived(2, 0, 'start', legs), { scene, seed: 3 });
    playTo(1);
    return marks.scars.report().live;
  };

  it('stays there once play goes on, and is nothing under legs that never touch it', () => {
    expect(left('roll', 'biped-legs')).toBeGreaterThan(0);
    expect(left('roll', 'hover-legs')).toBe(0);
  });
});
