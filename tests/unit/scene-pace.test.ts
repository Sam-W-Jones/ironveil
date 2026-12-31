import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { isHome } from '../../src/data/sceneContent';
import { captionTime, LEAST_SHOT, readFor, shotTimes } from '../../src/data/scenePace';
import type { SceneDef } from '../../src/data/sceneSchemas';
import { secondsOf } from '../../src/stage/scenes/sceneRun';
import { book } from './sceneStage';

/** The owner found that the scenes shifted too quickly: every shot is there to be seen, and every word to be read. */

const tuning = defaultTuning();
const each = [...book.scenes.values()].map((scene) => [scene.id, scene] as const);

/** The ways a scene is shown: at its quickest, and in brief if it ever is. `seconds` are those of the whole of it. */
function showings(scene: SceneDef): { name: string; seconds: number; from: number }[] {
  const pace = 1 - scene.vary.pace;
  const full = { name: 'in full', seconds: secondsOf(scene, tuning, pace, false), from: 0 };
  if (scene.joins > 0) return [full, { ...full, name: 'after the launch', from: scene.joins }];
  if (scene.brief === 0) return [full];
  const seconds = secondsOf(scene, tuning, pace, true);
  return [full, { name: 'in brief', seconds, from: scene.brief }];
}

describe.each(each)('the scene %s', (_, scene) => {
  it('has no shot too short to be seen', () => {
    for (const { name, seconds, from } of showings(scene)) {
      shotTimes(scene, seconds, from).forEach(({ blow, lasts }, i) => {
        if (!blow) expect(lasts, `${name}, shot ${i}`).toBeGreaterThanOrEqual(LEAST_SHOT);
      });
    }
  });

  it('has its words up for as long as they take to read', () => {
    for (const { name, seconds, from } of showings(scene)) {
      for (const cue of scene.cues) {
        if (cue.kind !== 'caption') continue;
        const least = readFor(cue.under ?? cue.text);
        expect(captionTime(cue, seconds, from), `${name}: ${cue.text}`).toBeGreaterThan(least);
        // And they are gone before play goes on.
        expect(cue.until).toBeLessThanOrEqual(0.95);
      }
    }
  });
});

describe('the landing a run begins with', () => {
  const scene = [...book.scenes.values()].find(({ first }) => first)!;

  it('takes its time: three shots at most, and none under 1.2 s', () => {
    const [full, joined] = showings(scene);
    expect(full!.seconds).toBeGreaterThan(5.5);
    expect(full!.seconds).toBeLessThan(6.5);
    for (const { seconds, from } of [full!, joined!]) {
      const shots = shotTimes(scene, seconds, from);
      expect(shots.length).toBeLessThanOrEqual(3);
      for (const { lasts } of shots) expect(lasts).toBeGreaterThanOrEqual(1.2);
    }
  });

  it('holds on one knee for well over a second, with nothing cut in the middle of it', () => {
    const poses = scene.cast.mech!.pose;
    const down = poses.findIndex(({ pose }) => pose === 'fistDown');
    const [from, to] = [poses[down]!.at, poses[down + 1]!.at];
    expect((to - from) * secondsOf(scene, tuning, 1 - scene.vary.pace, false)).toBeGreaterThan(1);
    const cuts = scene.shots.filter((shot) => !isHome(shot) && shot.at > from && shot.at < to);
    expect(cuts.length).toBeLessThanOrEqual(1);
  });
});
