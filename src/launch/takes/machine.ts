import type { Take } from '../score';
import { clang, eachRing, every, grow, held, hit } from '../writing';

/** A stub, to be written over: metal that answers the clamps and rings, one blow, and one held wall of sound. */
export const machine: Take = ({ cues, beat, rings }) => {
  const { lockLeft, lockRight, shots, hush, fire, open, dive, end } = cues;
  return {
    mix: { drive: 1.5 },
    notes: [
      clang(lockLeft + beat / 4, 0.8, 33, { pan: -0.5 }),
      clang(lockRight + beat / 4, 0.8, 34, { pan: 0.5 }),
      held('drone', shots.eyes.from, hush - shots.eyes.from, 0.7, {
        ...{ pitch: 26, apart: 1, rough: [0.1, 0.9] },
      }),
      ...every(shots.doors.from, hush, beat, (at, i) => [
        hit('kick', at, 0.8),
        ...(i % 2 ? [hit('snare', at + beat / 2, 0.7)] : []),
      ]),
      ...eachRing(rings, ({ at, i, share }) =>
        clang(at, grow(0.3, 0.8, share), i % 2 ? 38 : 39, {
          ...{ ms: 240, ratio: i % 2 ? 2.31 : 1.47, pan: i % 2 ? 0.7 : -0.7 },
        }),
      ),
      hit('kick', fire, 1, { ms: 1800, room: 0.6 }),
      hit('snare', fire, 1),
      held('bass', fire, beat * 4, 1, { pitch: 26, open: [0.9, 0.2], drive: [1, 0.3] }),
      ...every(open, dive, beat, (at) => hit('kick', at, 0.9)),
      held('brass', open, end - open, 1, {
        ...{ pitches: [38, 45, 50, 63], open: [0.5, 0.75], rise: 40, drive: 0.4 },
      }),
    ],
  };
};
