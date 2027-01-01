import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { isHome } from '../../src/data/sceneContent';
import { captionTime, LEAST_HOME, LEAST_SHOT, readFor, shotTimes } from '../../src/data/scenePace';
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
  if (scene.brief === 0) return [full];
  const seconds = secondsOf(scene, tuning, pace, true);
  return [full, { name: 'in brief', seconds, from: scene.brief }];
}

describe.each(each)('the scene %s', (_, scene) => {
  it('has no shot too short to be seen', () => {
    for (const { name, seconds, from } of showings(scene)) {
      shotTimes(scene, seconds, from).forEach(({ blow, home, lasts }, i) => {
        const least = home ? LEAST_HOME : LEAST_SHOT;
        if (!blow) expect(lasts, `${name}, shot ${i}`).toBeGreaterThanOrEqual(least);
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
    const { seconds } = showings(scene)[0]!;
    expect(seconds).toBeGreaterThan(6);
    expect(seconds).toBeLessThan(7.2);
    const shots = shotTimes(scene, seconds);
    expect(shots.length).toBeLessThanOrEqual(3);
    for (const { lasts } of shots) expect(lasts).toBeGreaterThanOrEqual(1.8);
  });

  it('is one long look: where a shot follows on another, it takes over from just where that ended', () => {
    const seen = scene.shots.flatMap((shot) => (isHome(shot) ? [] : [shot]));
    for (const legs of [undefined, 'six', 'four', 'tracks'] as const) {
      const looks = seen.map((shot) => {
        const other = legs && shot[legs];
        const from = { ...shot.from, ...other?.from };
        return { from, to: { ...from, ...shot.to, ...other?.to } };
      });
      looks.slice(1).forEach(({ from }, i) => expect(from).toEqual(looks[i]!.to));
    }
  });

  it('stands up before it is left, and stands there for a moment, seen from the front', () => {
    const { pose } = scene.cast.mech!;
    const seconds = showings(scene)[0]!.seconds;
    const up = pose.find((key) => key.pose === 'squared')!.at;
    const home = scene.shots.find(isHome)!.at;
    expect((home - up) * seconds).toBeGreaterThan(0.4);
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
