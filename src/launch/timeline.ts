import type { Tuning } from '../config/tuning';

/**
 * When everything in a launch happens. All of it falls on one beat, which the
 * music keeps too: the shots change on it, and each blow lands on it or
 * halfway between. Nothing here moves or sounds; it is only times.
 */

/** The shots, in order. Those up to `doors` play under the words, and the rest once they have been read. */
export const SHOTS = [
  /** The mech comes down out of the dark over the camera. */
  'lower',
  /** It lands on the sled, and the camera goes round it. */
  'stand',
  /** The clamps close on its feet. */
  'lockLeft',
  'lockRight',
  /** Four quick looks: the eyes, an arm, the vents on its back, the number on its chest. */
  'eyes',
  'hand',
  'vent',
  'number',
  /** From behind, down the barrel, as the outer doors part. */
  'doors',
  /** The rings light, away from it. */
  'rails',
  /** From in front: it leans into the brace. */
  'brace',
  /** The same, held. */
  'hold',
  /** Beside the rail, as it goes past. */
  'pass',
  /** With it, down the barrel. */
  'ride',
  /** Out of the ship's side. */
  'out',
  /** Clear of the ship, its thrusters open. */
  'pose',
  /** Over, and down. */
  'dive',
] as const;
export type ShotName = (typeof SHOTS)[number];

/** Which setting says how many beats a shot takes. */
const BEATS = {
  lower: 'lowerBeats',
  stand: 'standBeats',
  lockLeft: 'closeBeats',
  lockRight: 'closeBeats',
  eyes: 'closeBeats',
  hand: 'closeBeats',
  vent: 'closeBeats',
  number: 'closeBeats',
  doors: 'doorsBeats',
  rails: 'railsBeats',
  brace: 'braceBeats',
  hold: 'holdBeats',
  pass: 'passBeats',
  ride: 'rideBeats',
  out: 'outBeats',
  pose: 'poseBeats',
  dive: 'diveBeats',
} as const satisfies Record<ShotName, keyof Tuning['launch']>;

/** The shots that go on longer while there are words still to read, in the order they take a beat more. */
const PATIENT: readonly ShotName[] = ['doors', 'stand', 'lower'];

/** How many rings light in each fifth of the time they have: faster and faster, and always in time. */
const RINGS_LIT = [2, 3, 4, 6, 8] as const;
/** How many rings the barrel has: those, and the last one, which lights as the hold begins. */
export const RINGS = RINGS_LIT.reduce((sum, n) => sum + n, 1);

/** When a shot is on, in milliseconds from the start. */
export interface Span {
  readonly from: number;
  readonly to: number;
}

/** Every time in a launch, in milliseconds from when the picture comes up. */
export interface Cues {
  readonly beat: number;
  readonly shots: Readonly<Record<ShotName, Span>>;
  /** Its feet meet the sled, and each clamp shuts. */
  readonly touch: number;
  readonly lockLeft: number;
  readonly lockRight: number;
  /** The eyes light, the arm moves, the vents open, and the outer doors begin to part. */
  readonly eyes: number;
  readonly hand: number;
  readonly vent: number;
  readonly doors: number;
  /** When each ring lights. */
  readonly rings: readonly number[];
  /** Everything goes quiet; it is fired; it leaves the muzzle; its thrusters open; it turns over. */
  readonly hush: number;
  readonly fire: number;
  readonly muzzle: number;
  readonly open: number;
  readonly dive: number;
  /** When it has finished turning over. */
  readonly flipped: number;
  readonly end: number;
}

/** Works out the times of a launch whose last word has been read at `wordsEnd`. */
export function cuesOf(wordsEnd: number, time: Tuning['launch']): Cues {
  const beat = time.beatMs;
  const beats = Object.fromEntries(SHOTS.map((name) => [name, time[BEATS[name]]])) as Record<
    ShotName,
    number
  >;
  const under = SHOTS.slice(0, SHOTS.indexOf('rails'));
  const spoken = (): number => under.reduce((sum, name) => sum + beats[name], 0) * beat;
  // The rails wait for the last of the words, by whole beats.
  for (let i = 0; spoken() < wordsEnd; i++) beats[PATIENT[i % PATIENT.length]] += 1;
  let at = 0;
  const shots = {} as Record<ShotName, Span>;
  for (const name of SHOTS) {
    shots[name] = { from: at, to: at + beats[name] * beat };
    at = shots[name].to;
  }
  const into = (name: ShotName, share: number): number => shots[name].from + share * beat;
  return {
    beat,
    shots,
    touch: shots.stand.from,
    lockLeft: into('lockLeft', 0.5),
    lockRight: into('lockRight', 0.5),
    eyes: into('eyes', 0.4),
    hand: into('hand', 0.4),
    vent: into('vent', 0.35),
    doors: into('doors', 0.5),
    rings: ringTimes(shots.rails.from, shots.hold.from),
    hush: shots.hold.from,
    fire: shots.pass.from,
    muzzle: into('out', 0.5),
    open: into('pose', 1),
    dive: shots.dive.from,
    flipped: shots.dive.from + time.flipBeats * beat,
    end: at,
  };
}

function ringTimes(from: number, to: number): number[] {
  const step = (to - from) / RINGS_LIT.length;
  const times = RINGS_LIT.flatMap((count, i) =>
    Array.from({ length: count }, (_, j) => from + (i + j / count) * step),
  );
  return [...times, to];
}

/** Which shot is on at `ms`: the last once they are over. */
export const shotAt = (ms: number, { shots }: Cues): ShotName =>
  SHOTS.find((name) => ms < shots[name].to) ?? 'dive';

/** How many rings are lit at `ms`, with the share of the next one's wait that has passed. 0 before the first. */
export function ringsLit(ms: number, { rings }: Cues): number {
  const next = rings.findIndex((at) => ms < at);
  if (next === 0) return 0;
  if (next < 0) return rings.length + (ms - rings[rings.length - 1]) / 1000;
  return next + (ms - rings[next - 1]) / (rings[next] - rings[next - 1]);
}

/** The still pictures that tell the same story to one who asked for less motion. */
export const STILLS = ['stand', 'eyes', 'rails', 'out', 'pose'] as const;
export type StillName = (typeof STILLS)[number];

/** A picture that does not move: which shot it is of, how far into that shot, and the moment it shows. */
export interface Still {
  readonly name: StillName;
  readonly share: number;
  readonly ms: number;
}

/** Which still picture is up at `ms`. */
export function stillAt(ms: number, cues: Cues): Still {
  const { shots } = cues;
  if (ms < shots.eyes.from) return { name: 'stand', share: 0.75, ms: shots.lockRight.to };
  if (ms < shots.doors.from) return { name: 'eyes', share: 0.9, ms: shots.eyes.to };
  if (ms < shots.pass.from) return { name: 'rails', share: 0.35, ms: shots.hold.from };
  if (ms < shots.pose.from) return { name: 'out', share: 0.5, ms: cues.muzzle + cues.beat * 0.74 };
  return { name: 'pose', share: 0.72, ms: mixed(cues.open, cues.dive) };
}

const mixed = (a: number, b: number): number => a + (b - a) * 0.7;
