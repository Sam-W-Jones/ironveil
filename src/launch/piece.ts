import type { Line, Note, Write } from './score';
import { call, far, gates } from './pieceVoices';
import { clang, eachRing, every, grow, held, hit } from './writing';

/** D, and the fifths over it. What makes it dark is what is laid against them: E flat, always. */
const FIFTHS = [38, 45, 50, 57];
/** The one chord of the rings. It is all there from the first: only its filter keeps the top of it back. */
const CHORD = [38, 45, 50, 55, 57, 63];

/**
 * The launch's music. Vast, slow and lonely: brass, a sub and a drone in a great dark room, and
 * no drums until the barrel. What is big is made so by what is taken away before it.
 */
export const piece: Write = ({ cues, beat, rings, blow }) => {
  const { touch, shots, hush, fire, muzzle, tip, burn, cloud, clear, brake } = cues;
  const { stand, eyes, doors, rails, brace, ride, out, over } = shots;
  // What is held into the blow is cut off by it: it is written longer, for a blow that comes late.
  const late = blow + beat * 2;
  const lone = (at: number, ms: number, vel: number, pitch: number, rise?: number): Note =>
    held('own', at, ms, vel, { pitches: [pitch], make: far(pitch, rise), room: 0.6 });
  /** A blow on the lowest D there is. */
  const boom = (at: number, vel: number, beats: number, dip = 1): Note =>
    hit('kick', at, vel, { ms: beats * beat, pitch: 26, dip });
  /** Struck a long way off: the hall is most of it. */
  const girder = (at: number, vel: number, pitch: number, pan = 0): Note =>
    clang(at, vel, pitch, { ms: beat * 2, index: 3, room: 0.9, pan });
  const between = (from: number, to: number) => [from, to - from] as const;
  /** Brass that slides through its notes. */
  const calls = (at: number, to: number, vel: number, line: Line, slow = 1, open?: number): Note =>
    held('own', at, to - at, vel, {
      ...{ pitches: line.map(([, pitch]) => pitch), line, room: 0.35 },
      make: call(line, slow, open),
    });

  return {
    slide: 120,
    chokes: [
      // Outside there is no hall: what was ringing in it is a long way off until it tips over.
      { at: out.from, ms: tip - out.from, left: 0.22 },
      // In the cloud next to nothing is left but the wind.
      { at: cloud, ms: clear - cloud, left: 0.16 },
      // And most of it goes just before the blow, which opens it again.
      { at: blow - beat / 2, ms: beat * 2.5, left: 0.3 },
    ],
    notes: [
      // Down out of the dark: a far tone, and something under it that has not arrived yet.
      lone(0, touch + beat, 0.09, 69, 0.7),
      held('drone', 0, doors.from, 0.13, { pitch: 38, rough: [0, 0.3], rise: touch }),

      // It lands, and the first chord is as slow as the hall is long.
      held('sub', touch, beat * 2, 0.32, { pitch: 38, to: 26 }),
      held('brass', ...between(stand.from, eyes.from), 0.3, {
        ...{ pitches: [38, 45], open: [0.1, 0.55], peak: 0.45 },
      }),
      // Each clamp is answered from the far end of the hall.
      girder(cues.lockLeft + beat / 2, 0.12, 33, -0.4),
      girder(cues.lockRight + beat / 2, 0.12, 34, 0.4),
      held('brass', ...between(eyes.from, doors.from), 0.17, {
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
      lone(...between(muzzle, over.from + beat / 2), 0.26, 69, 0.4),

      // It goes over, and all of it drops away under it: a line that sinks for as long as the
      // planet comes up, and the rub that will be the burning air, still far off.
      boom(tip, 0.5, 2.5, 0.5),
      held('sub', ...between(tip, burn), 0.26, { pitch: 38, to: 26, rise: 60 }),
      held('brass', ...between(tip, burn + beat / 2), 0.28, {
        ...{ pitches: [38, 45, 53, 57], open: [0.62, 0.24], peak: 1, rise: 30, drive: 0.35 },
      }),
      calls(
        ...([tip, cloud, 0.24] as const),
        [
          [0, 74],
          [beat * 1.5, 69],
          [beat * 3, 67],
          [burn - tip, 63],
        ],
        ...[4, 0.7],
      ),
      held('drone', ...between(tip, cloud), 0.3, { pitch: 26, rough: [0, 1], rise: beat * 3 }),

      // The burning air: thicker and rougher, until the cloud shuts it off.
      boom(burn, 0.45, 2, 0.5),
      held('bass', ...between(burn, cloud), 0.62, {
        ...{ pitch: 26, open: [0.3, 0.8], drive: [0.3, 1], rise: beat },
      }),
      held('brass', ...between(burn, cloud), 0.4, {
        ...{ pitches: [38, 39, 45, 51, 57], open: [0.3, 0.88], peak: 1, rise: beat, drive: 0.5 },
      }),
      held('sweep', ...between(burn, cloud), 0.13, { up: true, pitch: 38, noise: 1 }),
      lone(...between(cloud, clear), 0.34, 75, 0.5),

      // The ground is there: the call, over the lowest thing there is. Its last note does not settle.
      boom(clear, 0.6, 3, 0.5),
      held('sub', clear + beat, beat * 2, 0.24, { pitch: 26 }),
      calls(clear, late, 0.28, [
        [0, 74],
        [beat * 1.5, 69],
        [brake - clear, 75],
      ]),
      held('brass', ...between(clear, brake + beat / 2), 0.32, {
        ...{ pitches: [38, 45, 50, 57, 62], open: [0.5, 0.85], rise: 30, drive: 0.35 },
      }),

      // The burn against the fall: everything leans on the half step, and the barrel's pulse is back.
      boom(brake, 0.45, 2, 0.4),
      held('brass', ...between(brake, late), 0.31, {
        pitches: [38, 45, 51, 57, 63],
        ...{ open: [0.32, 0.9], peak: (blow - brake) / (late - brake), rise: beat, drive: 0.45 },
      }),
      held('drone', ...between(brake, late), 0.24, { pitch: 26, rough: [0.3, 1], rise: beat }),
      ...every(brake, blow, beat / 4, (at, _i, share) =>
        held('pulse', at, beat * 0.23, grow(0.34, 0.66, share), {
          ...{ pitch: at < blow - beat - 1 ? 38 : 39, open: grow(0.3, 0.66, share), drive: 0.45 },
        }),
      ),
      held('sweep', ...between(brake + beat, blow), 0.12, { up: true, pitch: 38, noise: 1 }),
    ],
    // Down: the Ds and the fifths of the shot, lower, and left to die away until the hall has only
    // its one far tone. The clamps' two answers are in it.
    last: [
      boom(0, 1, 4, 0.5),
      held('bass', 0, beat * 2.5, 1, { pitch: 26, open: [0.86, 0.2], drive: [0.85, 0.3] }),
      held('brass', 0, beat * 9, 0.9, {
        ...{ pitches: [26, 38, 45, 50], open: [0.82, 0.12], peak: 0.7, rise: 6, drive: 0.45 },
        fall: beat * 8,
      }),
      held('sub', 0, beat * 9, 0.42, { pitch: 26, fall: beat * 7 }),
      girder(beat, 0.16, 33, -0.4),
      girder(beat * 2.5, 0.1, 34, 0.4),
      lone(beat * 2, beat * 7, 0.2, 69, 0.3),
    ],
  };
};
