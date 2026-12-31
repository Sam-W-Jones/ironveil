import type { Take } from '../score';
import { clang, eachRing, every, grow, held, hit } from '../writing';

/** A stub, to be written over: a pulse that opens with the rings, a drop on the shot, and a call on the pose. */
export const drive: Take = ({ cues, beat, rings }) => {
  const { shots, hush, fire, muzzle, open, dive, end } = cues;
  const step = beat / 4;
  const hot = { open: [0.75, 0.4], drive: 0.7 } as const;
  return {
    slide: 160,
    notes: [
      held('sub', shots.stand.from, beat * 3, 0.7, { pitch: 26 }),
      ...every(shots.eyes.from, hush, step, (at, i, share) =>
        held('pulse', at, step * 0.9, grow(0.35, 0.85, share), {
          pitch: i % 16 === 14 ? 39 : 38,
          open: grow(0.15, 0.7, share, 2),
          drive: grow(0, 0.6, share, 2),
        }),
      ),
      ...eachRing(rings, ({ at, i, share }) =>
        clang(at, grow(0.3, 0.7, share), i % 2 ? 33 : 38, { ms: 200, pan: i % 2 ? 0.6 : -0.6 }),
      ),
      held('sweep', shots.brace.from, beat, 0.8, { up: true, pitch: 38 }),
      held('sub', fire, beat * 2, 1, { pitch: 33, to: 26 }),
      ...every(fire, shots.out.from, beat, (at, i) => [
        hit('kick', at, 1),
        ...(i % 2 ? [hit('snare', at, 0.9)] : []),
        held('bass', at, beat * 0.95, 0.8, { pitch: i < 2 ? 26 : 27, ...hot }),
        hit('hat', at + beat / 2, 0.7),
      ]),
      held('pad', muzzle, open - muzzle, 0.4, { pitches: [50, 57], open: 0.35 }),
      hit('kick', open, 1, { ms: 700 }),
      held('sub', open, dive - open, 0.8, { pitch: 26 }),
      held('brass', open, dive - open, 0.9, { pitches: [38, 45, 50, 63], open: [0.35, 0.75] }),
      held('lead', open + beat, beat * 3, 0.8, {
        line: [
          [0, 69],
          [beat, 70],
          [beat * 2, 67],
        ],
        open: 0.62,
      }),
      held('drone', dive, end - dive, 0.7, { pitch: 38, rough: [0.4, 0] }),
    ],
  };
};
