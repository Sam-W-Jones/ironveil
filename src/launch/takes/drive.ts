import type { Note, Sheet, Take } from '../score';
import { clang, eachRing, every, grow, held, hit } from '../writing';

/**
 * Dark synthwave at full power. One engine runs through it, a pulse in sixteenths on D: it starts
 * shut at the clamps, opens with the rings, is choked by the breath, drops with the shot, and is
 * a long way off outside. The pose has the same engine on both sides, at half the pace.
 *
 * Everything leans on the half step over D. The bass goes F, E flat at the end of the barrel, for
 * the D outside to answer, and the one tune there is falls the same way out of the pose and into
 * the dive.
 */

/** The roots, in the lowest octave there is. An octave is 12. */
const [D, E_FLAT, F] = [26, 27, 29];
const FIFTH = 7;

/** The pulse's figure over a bar, in half steps from its root: flat, but for the last two of each half. */
const FIGURE = [0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, -2, 1];
/** How hard each quarter of a beat is, where no kick is there to give the pulse its shape. */
const LEAN = [1, 0.62, 0.8, 0.62];

const figure = (i: number): number => FIGURE[i % FIGURE.length]!;
const lean = (i: number): number => LEAN[i % LEAN.length]!;

/** The kick is on the root, like everything else down there. */
const kick = (at: number, vel: number, more: Parameters<typeof hit<'kick'>>[3] = {}): Note =>
  hit('kick', at, vel, { pitch: D, ...more });

/**
 * As struck metal dies away, what is left over its note is one and this many times as high. The
 * tuning's 1.47 leaves an F sharp over D, and this an F.
 */
const RATIO = 1.38;
/** A big short snare: a hard one, and one that fills the room that is cut off. */
const crack = (at: number, vel: number, gate: number): readonly Note[] => [
  hit('snare', at, vel, { gate: 0 }),
  hit('snare', at, vel, { gate, ms: 190 }),
];

/** It comes down in the dark, and lands. Only the landing shakes. */
const landing = ({ cues: { touch, eyes }, beat }: Sheet): readonly Note[] => [
  held('drone', 0, touch, 0.25, { pitch: D, rough: [0, 0.2], rise: touch * 0.95 }),
  kick(touch, 0.42, { ms: beat * 2.2, click: 0.2, room: 0.3 }),
  held('pad', touch, eyes - touch, 0.22, { pitches: [50, 57, 63], open: [0.12, 0.32], rise: beat }),
];

/**
 * The first clamp starts it in eighths, and the second in sixteenths. It idles an octave up, with
 * no floor under it. Then four looks, a beat each.
 */
const waking = ({ cues, beat }: Sheet): readonly Note[] => {
  const { lockLeft, lockRight, eyes, vent, shots } = cues;
  const step = beat / 4;
  const idle = D + 24;
  return [
    ...every(lockLeft, lockRight, step * 2, (at) =>
      held('pulse', at, step * 0.9, 0.5, { pitch: idle, open: 0.27 }),
    ),
    ...every(lockRight, shots.doors.from, step, (at, i, share) =>
      held('pulse', at, step * 0.9, 0.6 * lean(i), { pitch: idle, open: grow(0.28, 0.4, share) }),
    ),
    // The eyes: two notes a half step apart, that come up at once and go slowly.
    held('drone', eyes, vent - eyes, 0.34, { pitch: idle, rough: [0.45, 0], rise: 12 }),
    // The cut to its back has the engine stop, and one low note bend down under it.
    held('bass', shots.doors.from, beat * 0.9, 0.62, {
      ...{ pitch: E_FLAT, to: D, open: [0.45, 0.15], drive: [0.6, 0.2] },
    }),
    clang(shots.doors.from, 0.4, D + 12, { ms: 600, room: 0.4, ratio: RATIO }),
  ];
};

/** The doors part and the rings light: nothing climbs. It opens, it gets rougher, and there is more of it. */
const charging = ({ cues, beat, rings }: Sheet): readonly Note[] => {
  const { shots, hush } = cues;
  const step = beat / 4;
  const { doors, rails, brace } = shots;
  return [
    // The engine is back an octave down: that is its floor.
    ...every(doors.from, rails.from, step, (at, i, share) =>
      held('pulse', at, step * 0.9, 0.6 * lean(i), {
        pitch: D + 12 + figure(i),
        open: grow(0.3, 0.44, share),
      }),
    ),
    ...every(rails.from, brace.from, step, (at, i, share) =>
      held('pulse', at, step * 0.9, grow(0.5, 0.64, share), {
        pitch: D + 12 + figure(i),
        open: grow(0.44, 0.74, share),
        drive: grow(0.1, 0.75, share),
      }),
    ),
    ...every(doors.from, rails.from, beat * 2, (at) =>
      kick(at, 0.28, { click: 0.1, dip: 0.6, room: 0.3 }),
    ),
    ...every(rails.from, brace.from, beat, (at, _i, share) =>
      kick(at, grow(0.3, 0.5, share), { click: 0.4, dip: 1 }),
    ),
    // The brace loses the kick and the floor, so that the shot can bring them back.
    ...every(brace.from, hush, beat / 8, (at, _i, share) =>
      held('pulse', at, step * 0.42, 0.55, {
        ...{ pitch: D + 24, open: grow(0.55, 0.78, share), drive: 0.7 },
      }),
    ),
    held('drone', rails.from, hush - rails.from, 0.35, { pitch: D + 12, rough: [0, 0.9] }),
    held('pad', doors.from, hush - doors.from, 0.32, {
      ...{ pitches: [57, 62, 63], open: [0.15, 0.6], rise: hush - doors.from },
    }),
    ...eachRing(rings, ({ at, i, share }) =>
      clang(at, grow(0.2, 0.52, share), D + (i % 2 ? 7 : 12), {
        ...{ ms: grow(420, 150, share), index: grow(4, 11, share) },
        ...{ pan: i % 2 ? 0.7 : -0.7, ratio: RATIO },
      }),
    ),
    held('sweep', brace.from, hush - brace.from, 0.45, { up: true, pitch: D + 12, noise: 0.9 }),
  ];
};

type Open = Pick<Extract<Note, { voice: 'brass' }>, 'open' | 'rise' | 'peak'>;

/** The chord there is up to the muzzle: a root, its fifth and its octave, and no third. */
const wall = (root: number): readonly number[] => [root + 12, root + 12 + FIFTH, root + 24];

/** The shot, and four beats of barrel: the root holds for three of them, and the last one falls. */
const dropping = ({ cues: { fire, shots }, beat }: Sheet): readonly Note[] => {
  const step = beat / 4;
  const { ride, out } = shots;
  const last = out.from - beat;
  const hot = { rise: 8, drive: 0.6 };
  /** What the bass and the chord do for each root: held, for the kicks to push down. */
  const under = (at: number, ms: number, root: number): readonly Note[] => [
    held('bass', at, ms, 0.68, { pitch: root, open: [0.55, 0.9], drive: 0.9 }),
    held('sub', at, ms, 0.3, { pitch: root }),
  ];
  return [
    held('sub', fire, beat * 1.4, 1, { pitch: D + 12, to: D, rise: 3 }),
    clang(fire, 0.7, D, { ms: beat * 3, index: 12, ratio: RATIO, room: 0.4 }),
    held('sweep', fire, beat * 2, 0.7, { up: false, pitch: D, noise: 0.8, octaves: 4 }),
    ...every(fire, out.from, beat, (at, i) => [
      kick(at, 1, { pitch: at < last - 1 ? D : F, ms: i ? 380 : 800 }),
      ...(i % 2 ? crack(at, 0.8, 3) : []),
    ]),
    ...every(fire, last, beat, (at) => under(at, beat * 0.98, D)),
    // The chord is struck with the shot, and an E flat with it. Then it is held, without.
    held('brass', fire, beat, 1, {
      ...{ rise: 4, drive: 0.75, pitches: [...wall(D), E_FLAT + 36], open: [0.92, 0.6], peak: 1 },
    }),
    held('brass', ride.from, last - ride.from, 0.38, {
      ...{ ...hot, pitches: wall(D), open: [0.5, 0.66], peak: 1 },
    }),
    ...[F, E_FLAT].flatMap((root, i) => {
      const at = last + (i * beat) / 2;
      const ms = beat * 0.48;
      return [
        ...under(at, ms, root),
        held('brass', at, ms, 0.44, { ...hot, pitches: wall(root), open: 0.68 }),
      ];
    }),
    // The engine is in with the ride, wide open. It is hardest where the kick is not.
    ...every(ride.from, out.from, step, (at, i) => {
      const root = at < last - 1 ? D : at < last + beat / 2 - 1 ? F : E_FLAT;
      return held('pulse', at, step * 0.9, i % 4 ? 0.62 : 0.35, {
        ...{ pitch: root + 12, open: i % 4 ? 0.78 : 0.6, drive: 0.75 },
      });
    }),
    // The rings go by, on one side and on the other.
    ...every(ride.from, out.from, step, (at, i) =>
      clang(at, i % 4 ? 0.6 : 0.85, D + (i % 2 ? 19 : 24), {
        ...{ ms: 100, index: 6, pan: i % 2 ? 0.8 : -0.8, ratio: RATIO },
      }),
    ),
  ];
};

/** Out of the ship: next to nothing, and the engine a long way off. */
const outside = ({ cues: { muzzle, tip: open }, beat }: Sheet): readonly Note[] => {
  const step = beat / 4;
  return [
    ...every(muzzle, open - beat, step, (at, i) =>
      held('pulse', at, step * 0.8, 0.3 * lean(i), { pitch: D + 24, open: 0.2, room: 0.8 }),
    ),
    held('sweep', open - beat, beat * 0.75, 0.3, { up: true, pitch: D + 12, noise: 1 }),
  ];
};

/** It tips over: half the pace, and the engine out to both sides. The tune is four notes, and on the last of them the air burns. */
const flying = ({ cues: { tip: open, burn: dive, end }, beat }: Sheet): readonly Note[] => {
  const step = beat / 4;
  const turn = dive - beat;
  /**
   * D minor, with only its roots driven. A root and its fifth driven together make a major third of
   * themselves, which is what was left ringing at the very end.
   */
  const minor = (at: number, ms: number, vel: number, more: Open): readonly Note[] => [
    held('brass', at, ms, vel, { ...more, pitches: [D + 12, D + 24], drive: 0.35 }),
    held('brass', at, ms, vel, { ...more, pitches: [D + 12 + FIFTH, F + 24, D + 24 + FIFTH] }),
  ];
  /** The open fifth again, taken apart: its root is in one ear and its fifth in the other. */
  const apart = (at: number, ms: number, root: number): readonly Note[] =>
    [root + 24, root + 24 + FIFTH].map((pitch, i) =>
      held('bass', at, ms, 0.5, { pitch, open: [0.6, 0.76], drive: 0.6, pan: i ? 1 : -1 }),
    );
  return [
    kick(open, 1, { ms: 900 }),
    kick(open + beat * 1.5, 0.9),
    ...crack(open + beat * 2, 0.55, 4.5),
    kick(turn, 0.95, { pitch: E_FLAT }),
    kick(dive, 1, { ms: 800 }),
    held('sub', open, turn - open, 0.4, { pitch: D }),
    held('sub', turn, beat, 0.4, { pitch: E_FLAT }),
    ...minor(open, turn - open, 0.55, { open: [0.45, 0.64], rise: 25, peak: 0.9 }),
    held('brass', turn, beat, 0.62, {
      ...{ pitches: [...wall(E_FLAT), E_FLAT + 24 + FIFTH], drive: 0.35, open: 0.62, rise: 12 },
    }),
    ...every(open, dive, step, (at, i) =>
      held('pulse', at, step * 0.9, 0.45, {
        pitch: (at < turn - 1 ? D : E_FLAT) + 12,
        ...{ open: i % 4 ? 0.62 : 0.72, drive: 0.6 },
      }),
    ),
    // An octave up, and to the left and the right in turn.
    ...every(open, dive, step, (at, i) =>
      held('pulse', at, step * 0.9, 0.4, {
        pitch: (at < turn - 1 ? D : E_FLAT) + 24,
        ...{ open: 0.68, drive: 0.5, pan: i % 2 ? 0.9 : -0.9 },
      }),
    ),
    ...apart(open, turn - open, D),
    ...apart(turn, beat, E_FLAT),
    held('lead', open + beat, end - open - beat, 0.72, {
      line: [
        [0, 69],
        [beat, 77],
        [beat * 2, 75],
        [beat * 3, 74],
      ],
      ...{ open: [0.7, 0.3], drive: 0.5 },
    }),
    // It turns over, and the filter shuts on all of it.
    held('bass', dive, end - dive, 0.6, { pitch: D, open: [0.75, 0.05], drive: [0.8, 0.1] }),
    ...minor(dive, end - dive, 0.5, { open: [0.66, 0.1], rise: 10, peak: 1 }),
    ...every(dive, end, step, (at, i, share) =>
      held('pulse', at, step * 0.9, grow(0.6, 0.35, share) * lean(i), {
        pitch: D + 12,
        ...{ open: grow(0.65, 0.12, share), drive: grow(0.6, 0, share) },
      }),
    ),
  ];
};

export const drive: Take = (sheet) => {
  const { cues, beat } = sheet;
  return {
    slide: 150,
    mix: { dip: 1.2 },
    notes: [landing, waking, charging, dropping, outside, flying]
      .flatMap((part) => part(sheet))
      // The shots can be set so short that there is no room for some of them.
      .filter(({ ms = 1 }) => ms > 0),
    // The way out is cut off with the picture, and what is left of the barrel is gone when it is back.
    chokes: [{ at: cues.shots.out.from, ms: beat / 2 }],
  };
};
