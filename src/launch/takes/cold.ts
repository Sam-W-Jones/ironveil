import type { Take } from '../score';
import { clang, eachRing, every, grow, held, hit } from '../writing';

/** A stub, to be written over: a drone, one chord that opens with the rings, and the same at full height for the pose. */
export const cold: Take = ({ cues, beat, rings }) => {
  const { touch, shots, hush, fire, muzzle, open, dive, end } = cues;
  const pitches = [38, 45, 50, 55];
  return {
    slide: 260,
    mix: { room: 1.6 },
    notes: [
      held('drone', touch, hush - touch, 0.6, { pitch: 26, rough: [0, 0.5] }),
      held('brass', shots.rails.from, hush - shots.rails.from, 0.6, {
        ...{ pitches, open: [0.1, 0.6], peak: 1 },
      }),
      ...eachRing(rings, ({ at, share }) =>
        clang(at, grow(0.1, 0.35, share), 38, { ms: 500, index: 3, room: 0.5 }),
      ),
      hit('kick', fire, 1, { ms: 1400 }),
      held('sub', fire, beat * 4, 1, { pitch: 38, to: 26 }),
      ...every(fire + beat / 4, shots.out.from, beat / 4, (at, _i, share) =>
        held('pulse', at, beat * 0.2, 0.6, { pitch: 38, open: grow(0.6, 0.2, share) }),
      ),
      held('pad', muzzle, open - muzzle, 0.3, { pitches: [57, 62], open: 0.3 }),
      held('brass', open, dive - open, 1, { pitches, open: [0.4, 0.8], rise: 120 }),
      held('sub', open, end - open, 0.9, { pitch: 26 }),
    ],
  };
};
