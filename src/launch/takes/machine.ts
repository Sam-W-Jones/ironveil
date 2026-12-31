import type { Take } from '../score';
import { clang, eachRing, every, grow, held, hit } from '../writing';
import { figure } from './machine/blows';
import { klaxon } from './machine/klaxon';
import { tear } from './machine/tear';

/** All the notes there are: D, the E flat that rubs on it, and the A that props up the wall at the end. */
const [LOW_D, LOW_E_FLAT, D, E_FLAT, A] = [26, 27, 38, 39, 45];
/** The alarm's two. It falls from the first to the second, until it jams on both. */
const [ALARM, UNDER] = [51, 50];
/**
 * How far a plate's second note is from its first, on D and on E flat. What rings over D is then a
 * minor third, sixth and seventh. Most other ratios put a major third there, however rough it is.
 */
const [ON_D, ON_E_FLAT] = [1.4, 2.31];
/** A kick that is not to push the rest down, as all of it comes at once. */
const TOGETHER = 0.25;

/**
 * The launch as a machine that plays itself. Its clamps strike and the hall strikes back, it sounds
 * its alarm, its drums turn over with pieces missing, and one blow throws you out. No tune.
 */
export const machine: Take = ({ cues, beat, rings }) => {
  const { touch, shots, eyes, hush, fire, open, dive, flipped, end } = cues;
  const step = beat / 4;
  const { from: out } = shots.out;
  const brake = Math.max(dive, flipped - beat * 0.7);

  // The alarm goes every other beat, nearer each time, until it jams under the brace.
  const alarm = every(shots.number.from, shots.brace.from, beat * 2, (at, _i, share) =>
    [ALARM, UNDER].map((pitch, i) => {
      const room = grow(0.7, 0.2, share);
      return klaxon(at + (i * beat) / 2, beat * 0.46, grow(0.3, 0.55, share), [pitch], room);
    }),
  );

  return {
    mix: { drive: 1.4, room: 1.2, dip: 1.3 },
    // The wall goes over with it at full height, and is braked by hand just before it lands: a long
    // slide down would sound like something that has failed.
    chokes: [
      { at: out, ms: open - out, left: 0.15 },
      { at: brake, ms: flipped - brake, slide: (flipped - brake) * 0.8 },
    ],
    notes: [
      // A hall that hums, and stops as the feet come down.
      held('drone', 0, touch, 0.4, { pitch: D, rough: [0, 0.1], rise: touch * 0.8 }),
      hit('kick', touch, 0.6, { pitch: LOW_D, ms: 650, click: 0.3 }),
      clang(touch, 0.5, LOW_D, { ratio: ON_D, ms: 1300, room: 0.6 }),
      // It goes on standing while there are words to read, and something far off goes on working.
      ...every(touch + beat * 2, shots.lockLeft.from, beat * 2, (at) =>
        clang(at, 0.25, LOW_D, { ratio: ON_D, ms: 900, room: 0.9, pan: -0.5 }),
      ),

      // Each clamp shuts halfway through its shot, and is answered from the other side on the cut.
      clang(shots.lockRight.from, 0.6, E_FLAT, { pan: 0.7, room: 0.5, ratio: ON_E_FLAT }),
      clang(shots.eyes.from, 0.7, D, { pan: -0.7, room: 0.5, ratio: ON_D }),

      // The current: on with the eyes, and rougher until it is cut.
      held('drone', eyes, hush - eyes, 0.32, { pitch: D, rough: [0, 1], rise: 60 }),
      hit('kick', shots.hand.from, 0.45, { ms: 300, click: 0.3 }),
      clang(shots.vent.from, 0.4, LOW_D, { pan: 0.5, room: 0.4, ratio: ON_D }),
      ...alarm,

      ...figure(shots.doors.from, shots.rails.from, step, 'K.....K.S...', 0.4),
      ...figure(shots.rails.from, shots.brace.from, step, 'K...S.k...K.S.KK', 0.42),
      // A great plate on each beat, and small ones that answer each other over it.
      ...eachRing(rings, ({ at, i, ms, share }) => {
        const beats = (at - shots.rails.from) / beat;
        const great = Math.abs(beats - Math.round(beats)) < 0.01;
        return clang(at, grow(0.34, 0.68, share), great ? D : i % 2 ? ALARM : UNDER, {
          ...{ pan: great ? 0 : i % 2 ? 0.8 : -0.8, ratio: !great && i % 2 ? ON_E_FLAT : ON_D },
          ...{ index: grow(5, 11, share), ms: great ? 420 : Math.min(300, ms * 2.4) },
          room: grow(0.4, 0, share),
        });
      }),
      // At the last nothing is under it but the current: the shot is to have the floor to itself.
      ...figure(shots.brace.from, hush, step, 'X...', 0.55),
      klaxon(shots.brace.from, beat, 0.75, [UNDER, ALARM]),

      // One blow, and what is left of it.
      hit('kick', fire, 1, { pitch: LOW_D, ms: 1900, room: 0.6, dip: TOGETHER }),
      hit('snare', fire, 1, { ms: 300 }),
      clang(fire, 1, LOW_D, { ratio: ON_D, ms: 2400, index: 16, room: 0.4 }),
      held('sub', fire, beat * 2, 0.6, { pitch: LOW_D }),
      held('bass', fire, out - fire, 0.4, { pitch: LOW_D, open: [1, 0.2], drive: [1, 0.2] }),
      tear(fire, out - fire, 0.85, [D, E_FLAT], [4000 / beat, 16000 / beat]),

      // Outside there is no air: only ears that ring.
      held('pad', out, open - out - step, 0.7, { pitches: [74, 75], open: 0.65, rise: 200 }),

      // The wall: a fifth, its octave, and the alarm's E flat over it all. It stands until it falls.
      // Two in tune and driven together would make a major third of themselves: each is by itself.
      ...[
        { vel: 0.9, pitches: [D, 50, 63] },
        { vel: 0.6, pitches: [A, 57] },
      ].map(({ vel, pitches }) =>
        held('brass', open, flipped - open, vel, {
          ...{ pitches, open: [0.75, 0.95], peak: 1, rise: 12, drive: 0.6 },
        }),
      ),
      held('bass', open, flipped - open, 0.5, { pitch: LOW_D, open: 0.7, drive: 0.8 }),
      held('sub', open, flipped - open, 0.3, { pitch: LOW_D }),
      ...figure(open, flipped, step, '..K.S..K..K.S.S.K.K.S', 0.7, LOW_D),
      hit('kick', open, 1, { pitch: LOW_D, ms: 700, dip: TOGETHER }),
      hit('snare', open, 1),

      // It lands on nothing, and the current is all that goes with it.
      hit('kick', flipped, 0.55, { pitch: LOW_D, ms: 850, room: 0.5 }),
      hit('snare', flipped, 0.7),
      clang(flipped, 0.8, LOW_E_FLAT, { ratio: ON_E_FLAT, ms: 1600, index: 12, room: 0.7 }),
      held('drone', flipped, end - flipped + beat * 2, 0.4, {
        ...{ pitch: D, rough: [0.7, 0], rise: 4 },
      }),
    ],
  };
};
