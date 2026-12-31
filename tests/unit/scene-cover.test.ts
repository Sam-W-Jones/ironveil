import { MeshBasicMaterial, PerspectiveCamera } from 'three';
import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { scenesOf } from '../../src/data/sceneContent';
import { NO_INPUT } from '../../src/sim/player';
import { createWorld, step, type World } from '../../src/sim/world';
import { BLOCK_SCALE } from '../../src/stage/blocks';
import { CoverMesh } from '../../src/stage/coverMesh';
import { coverGeometry } from '../../src/stage/coverModel';
import { spaceOf } from '../../src/stage/fightStage';
import { distanceTo, shareOfFrame } from '../../src/stage/scenes/inTheWay';
import { castOf, leftOutOf, type Blocked } from '../../src/stage/scenes/leftOut';
import { SceneCamera } from '../../src/stage/scenes/sceneCamera';
import { destroy, runThatMeets } from '../../dev/bossRoom';
import { arrived, book, content, playView, stageScene } from './sceneStage';

/** Cover near to a scene's camera is a blank wall over a corner of the picture, so it is left out. */

const tuning = defaultTuning();
const space = spaceOf(tuning.stage);
const { coverShare, coverNear } = tuning.scenes;

/** A camera at a place on the stage that looks at another. */
function looking(from: [number, number, number], to: [number, number, number]): PerspectiveCamera {
  const camera = new PerspectiveCamera(40, 16 / 9, 1, 4000);
  camera.position.set(...from);
  camera.lookAt(...to);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  return camera;
}

describe('how much of the picture a block takes', () => {
  const block = { x: -50, y: -40, w: 100, h: 80 };

  it('is nothing behind the camera or beside the picture, all of it close by, and less further off', () => {
    const share = (z: number, to: [number, number, number] = [0, 10, 0]): number =>
      shareOfFrame(block, space, looking([0, 10, z], to));
    expect(share(300, [0, 10, 900])).toBe(0);
    expect(share(300, [900, 10, 300])).toBe(0);
    expect(share(70)).toBeCloseTo(1, 1);
    const shares = [150, 300, 600, 1200].map((z) => share(z));
    shares.forEach((it, i) => expect(it).toBeLessThan(shares[i - 1] ?? 1));
    expect(shares.at(-1)).toBeGreaterThan(0);
  });

  it('is what its face is on the screen, seen from the front', () => {
    const camera = looking([0, space.plane / 2, 1000], [0, space.plane / 2, 0]);
    const far = 1000 - 40 * (1 / Math.cos(space.tilt));
    const tall = 2 * Math.tan((20 * Math.PI) / 180) * Math.abs(far);
    const face = (100 / (tall * (16 / 9))) * (space.plane / tall);
    // The stage is stretched, so its near face may be a little nearer or further than that.
    expect(shareOfFrame(block, space, camera) / face).toBeGreaterThan(0.9);
    expect(shareOfFrame(block, space, camera) / face).toBeLessThan(1.1);
  });

  it('goes with how near it is, from its nearest side', () => {
    expect(distanceTo(block, space, { x: 0, z: 0 })).toBe(0);
    expect(distanceTo(block, space, { x: 80, z: 0 })).toBeCloseTo(30);
    expect(distanceTo(block, space, { x: -90, z: 0 })).toBeCloseTo(40);
  });
});

/** The showings of a scene in a row of rooms. */
function* showings(id: string, rooms: number, still = false) {
  const scene = book.scenes.get(id)!;
  const { slots } = content.builds.get('start')!;
  for (let i = 1; i <= rooms; i++) {
    const begin = (seed: number): World =>
      createWorld({ seed, tuning: defaultTuning(), content, build: slots, mode: 'run' });
    const world = scene.boss ? runThatMeets(scene.boss, i * 50, begin) : arrived(i, i % 3);
    if (scene.boss) step(world, NO_INPUT);
    const fell = scene.kind === 'end' ? destroy(world) : undefined;
    yield { world, ...stageScene(world, { scene, seed: i, still, ...(fell && { fell }) }) };
  }
}

/** What a scene was begun with, for looking at it without its picture. */
const shownBy = (run: unknown): Blocked => (run as { show: Blocked }).show;

describe('cover in the way of a scene', () => {
  const all = [...book.scenes.keys()];

  it.each(all)('is left out of %s before the picture goes home, and is back at the end', (id) => {
    for (const { world, run, playTo } of showings(id, id.startsWith('twain') ? 9 : 3)) {
      const show = shownBy(run);
      const cast = castOf(show);
      const camera = run.camera;
      let went = new Set(world.arena.cover.filter((rect) => run.leavesOut(rect)));
      let before = 0;
      playTo(
        1,
        () => {
          const view = new SceneCamera(show.shots, show.blocking, false);
          run.aim(playView(world));
          const out = new Set(world.arena.cover.filter((rect) => run.leavesOut(rect)));
          const { share } = run;
          if (share < view.homeAt) {
            // None goes or comes while the scene is on.
            expect([...out]).toEqual([...went]);
            const { who } = view
              .views()
              .filter(({ at }) => at <= share)
              .at(-1)!;
            const shown = cast.along(who, 1, share);
            const far = Math.hypot(shown.x - camera.position.x, shown.z - camera.position.z);
            for (const rect of world.arena.cover) {
              if (out.has(rect) || distanceTo(rect, space, camera.position) > far * coverNear)
                continue;
              // A little over, for the shaking of a blow.
              const taken = shareOfFrame(rect, space, camera);
              expect(taken, `${id} at ${share.toFixed(2)}`).toBeLessThan(coverShare + 0.02);
            }
          }
          for (const rect of went) {
            // One comes back with a cut, or out of sight.
            const cut = before < view.homeAt && share >= view.homeAt;
            if (out.has(rect) || cut) continue;
            expect(shareOfFrame(rect, space, camera), `${id} at ${share.toFixed(2)}`).toBeLessThan(
              0.01,
            );
          }
          [went, before] = [out, share];
        },
        1 / 30,
      );
      expect(went.size).toBe(0);
    }
  });

  it('is there to be left out in some rooms, by a rule that is in the tuning', () => {
    let out = 0;
    for (const { run } of showings('twain-in', 13)) {
      const show = shownBy(run);
      out += leftOutOf(show).blocks.size;
      const scenes = { ...show.tuning.scenes, coverShare: 1 };
      expect(leftOutOf({ ...show, tuning: { ...show.tuning, scenes } }).blocks.size).toBe(0);
    }
    expect(out).toBeGreaterThan(0);
  });

  it('is back at once where the picture stands still, since the way home is a cut there', () => {
    for (const { world, run, playTo } of showings('twain-in', 9, true)) {
      playTo(0.87);
      run.aim(playView(world));
      expect(world.arena.cover.filter((rect) => run.leavesOut(rect))).toEqual([]);
    }
  });

  it('is avoided by a landing, which has the whole room to choose its place in', () => {
    for (const { id } of scenesOf(book, 'landing')) {
      for (const { run } of showings(id, 9)) {
        expect(leftOutOf(shownBy(run)).blocks.size, id).toBe(0);
      }
    }
  });
});

describe('the cover of a room without some of it', () => {
  it('is drawn in as few goes as it takes, and in one when it is all there again', () => {
    const blocks = [0, 1, 2, 3].map((i) => ({ x: 100 * i, y: 40, w: 60, h: 40 }));
    const geometry = coverGeometry(blocks, 'yards', space)!;
    const material = new MeshBasicMaterial();
    const made = new CoverMesh(geometry, material, blocks, true);
    const { mesh } = made;
    const place = geometry.getAttribute('position');
    const drawn = (): number => geometry.groups.reduce((sum, { count }) => sum + count, 0);
    expect(mesh.material).toBe(material);
    made.show((rect) => rect === blocks[1]);
    // One material would take no notice of what is to be drawn.
    expect(mesh.material).toEqual([material]);
    expect(geometry.groups).toHaveLength(2);
    expect(drawn()).toBeLessThan(place.count);
    // All that is left is the others: that one stood from 100 to 160.
    for (const { start, count } of geometry.groups) {
      for (let i = start; i < start + count; i++) {
        const x = place.getX(i) * BLOCK_SCALE;
        expect(x < 80 || x > 180).toBe(true);
      }
    }
    made.show(null);
    expect(mesh.material).toBe(material);
    expect(drawn()).toBe(place.count);
  });
});
