import type { Note, Take } from '../score';
import { clang, eachRing, every, grow, held, hit } from '../writing';
import { call, far, gates } from './cold/voices';

/** D, and the fifths over it. What makes it dark is what is laid against them: E flat, always. */
const FIFTHS = [38, 45, 50, 57];
/** The one chord of the rings. It is all there from the first: only its filter keeps the top of it back. */
const CHORD = [38, 45, 50, 55, 57, 63];

/**
 * Vast, slow and lonely: brass, a sub and a drone in a great dark room, and no drums until the
 * barrel. What is big is made so by what is taken away before it.
 */
export const cold: Take = ({ cues, beat, rings }) => {
  const { touch, shots, hush, fire, muzzle, open, dive, end } = cues;
  const { stand, eyes, number, doors, rails, brace, ride, out, pose } = shots;
  const lone = (at: number, ms: number, vel: number, pitch: number, rise?: number): Note =>
    held('own', at, ms, vel, { pitches: [pitch], make: far(pitch, rise), room: 0.6 });
  /** A blow on the lowest D there is. */
  const boom = (at: number, vel: number, beats: number, dip = 1): Note =>
    hit('kick', at, vel, { ms: beats * beat, pitch: 26, dip });
  /** Struck a long way off: the hall is most of it. */
  const girder = (at: number, vel: number, pitch: number, pan = 0): Note =>
    clang(at, vel, pitch, { ms: beat * 2, index: 3, room: 0.9, pan });
  const between = (from: number, to: number) => [from, to - from] as const;

  return {
    slide: 120,
    mix: { room: 1.6 },
    // Outside there is no hall: what was ringing in it is a long way off until the wings open.
    chokes: [{ at: out.from, ms: open - out.from, left: 0.22 }],
    notes: [
      // Down out of the dark: a far tone, and something under it that has not arrived yet.
      lone(0, touch + beat, 0.09, 69, 0.7),
      held('drone', 0, number.from, 0.13, { pitch: 38, rough: [0, 0.3], rise: touch }),

      // It lands, and the first chord is as slow as the hall is long.
      held('sub', touch, beat * 2, 0.32, { pitch: 38, to: 26 }),
      held('brass', ...between(stand.from, eyes.from), 0.3, {
        ...{ pitches: [38, 45], open: [0.1, 0.55], peak: 0.45 },
      }),
      // Each clamp is answered from the far end of the hall.
      girder(cues.lockLeft + beat / 2, 0.12, 33, -0.4),
      girder(cues.lockRight + beat / 2, 0.12, 34, 0.4),
      held('brass', ...between(eyes.from, number.from), 0.17, {
        ...{ pitches: [39, 46, 51], open: [0.12, 0.5], peak: 0.6 },
      }),
      // Then all of it goes, but for one tone that does not belong.
      lone(...between(cues.eyes, doors.from), 0.08, 75, 0.6),

      // The doors part on something too big to see the whole of.
      held('sub', ...between(doors.from, rails.from), 0.26, { pitch: 26, rise: beat }),
      held('brass', ...between(doors.from, rails.from), 0.36, {
        ...{ pitches: [38, 45, 53, 57], open: [0.12, 0.62], peak: 0.75 },
      }),

      // The rings: one chord, held, that each of them opens further.
      held('own', ...between(rails.from, fire), 0.24, {
        pitches: CHORD,
        make: gates(CHORD, rings, between(rails.from, fire), [0.1, 0.6]),
      }),
      held('drone', ...between(rails.from, fire), 0.24, { pitch: 26, rough: [0, 0.9], rise: beat }),
      // Once in each beat something answers it from the far end of the hall.
      ...eachRing(rings, ({ at, share }) => {
        const beats = (at - rails.from) / beat;
        const on = Math.abs(beats - Math.round(beats)) < 0.01;
        return on ? girder(at, grow(0.08, 0.16, share), 33) : null;
      }),
      held('sweep', ...between(brace.from - beat, hush), 0.16, {
        ...{ up: true, pitch: 38, noise: 1 },
      }),

      // The shot: every D there is and the fifths over them, let go of almost at once.
      boom(fire, 1, 3),
      held('bass', fire, beat * 1.75, 1, { pitch: 26, open: [0.9, 0.3], drive: [0.9, 0.4] }),
      held('brass', fire, beat * 1.75, 1, {
        ...{ pitches: FIFTHS, open: [0.92, 0.2], peak: 1, rise: 6, drive: 0.45 },
      }),
      // The barrel: a pulse that does not change, as it opens, and blows at half its pace. The last
      // beat leans up a half step, and is cut off there.
      ...every(fire + beat / 4, out.from, beat / 4, (at, _i, share) =>
        held('pulse', at, beat * 0.23, grow(0.6, 0.85, share), {
          ...{ pitch: at < out.from - beat - 1 ? 38 : 39, open: grow(0.42, 0.75, share) },
          drive: 0.5,
        }),
      ),
      held('sub', ride.from, beat * 2, 0.5, { pitch: 26 }),
      held('sub', out.from - beat, beat * 1.5, 0.5, { pitch: 27 }),
      hit('kick', ride.from, 0.5, { pitch: 26 }),
      hit('snare', ride.from + beat, 0.5, { ms: 260, room: 0.4 }),
      hit('kick', out.from - beat, 0.55, { pitch: 27 }),
      held('brass', ride.from, out.from - ride.from + beat, 0.8, {
        ...{ pitches: [50, 57, 63], open: [0.1, 0.78], peak: 0.75, rise: beat * 3 },
      }),

      // Outside: one tone, and what is left of the hall.
      lone(...between(muzzle, pose.from + beat / 2), 0.26, 69, 0.4),

      // The call, at full height, over the lowest thing there is.
      boom(open, 0.52, 2.5, 0.5),
      held('sub', open + beat, beat * 3, 0.22, { pitch: 26 }),
      held('own', open, end + beat - open, 0.3, {
        pitches: [74, 69, 75],
        make: call([
          [0, 74],
          [beat * 2, 69],
          [dive - open, 75],
        ]),
        room: 0.3,
      }),
      held('brass', open, beat * 2.2, 0.42, {
        ...{ pitches: [38, 45, 53, 57, 62], open: [0.55, 0.88], rise: 30, drive: 0.35 },
      }),
      held('brass', open + beat * 2, dive - open - beat * 1.8, 0.34, {
        ...{ pitches: [38, 43, 50, 57, 65], open: [0.45, 0.75], rise: 60, drive: 0.35 },
      }),
      held('brass', dive, end - dive + beat, 0.38, {
        ...{ pitches: [38, 45, 50, 57, 63], open: [0.5, 0.85], peak: 0.4, rise: 60, drive: 0.35 },
      }),
      boom(dive, 0.45, 2, 0.5),
      held('sub', dive + beat, end - dive, 0.24, { pitch: 38, to: 26, rise: beat / 2 }),
      held('drone', open, end + beat - open, 0.2, { pitch: 38, rough: [0.5, 0], rise: 200 }),
    ],
  };
};
