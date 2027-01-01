import type { Tuning } from '../config/tuning';
import { mix } from './curve';

/**
 * When everything in a launch happens. All of it falls on one beat, which the
 * music keeps too: the shots change on it, and each blow lands on it or
 * halfway between. Nothing here moves or sounds; it is only times.
 */

/** The shots, in order. Those up to `doors` play under the words, and the rest once they have been read. */
export const SHOTS = [
  /** The mech comes down out of the dark over the camera. */
  'lower',
  /** It lands on the sled, and the camera goes on round it. */
  'stand',
  /** Low along the sled, from one foot to the other, as the clamps close on them. */
  'clamps',
  /** Up from an arm that is tried to the face, as its eyes light. */
  'eyes',
  /** From its back as the vents open, away down the hall, until the outer doors part behind it. */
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
  /** Behind it and then above it, as it tips over: the planet is below. */
  'over',
  /** Close behind its shoulder, down through burning air and into cloud. No cut from the one before. */
  'air',
  /** Out under the cloud, and down on the lit ground. */
  'under',
] as const;
export type ShotName = (typeof SHOTS)[number];

/** Which setting says how many beats a shot takes. */
const BEATS = {
  lower: 'lowerBeats',
  stand: 'standBeats',
  clamps: 'clampsBeats',
  eyes: 'eyesBeats',
  doors: 'doorsBeats',
  rails: 'railsBeats',
  brace: 'braceBeats',
  hold: 'holdBeats',
  pass: 'passBeats',
  ride: 'rideBeats',
  out: 'outBeats',
  over: 'overBeats',
  air: 'airBeats',
  under: 'underBeats',
} as const satisfies Record<ShotName, keyof Tuning['launch']>;

/** The shots that go on longer while there are words still to read, in the order they take a beat more. */
const PATIENT: readonly ShotName[] = ['doors', 'eyes', 'stand', 'clamps', 'lower'];

/** The shots after the ship, in which it falls. */
export const FALL = ['over', 'air', 'under'] as const satisfies readonly ShotName[];
export type FallShot = (typeof FALL)[number];
export const isFall = (shot: ShotName): shot is FallShot =>
  (FALL as readonly ShotName[]).includes(shot);

/** How many rings light in each seventh of the time they have, a beat as it is set: faster and faster, and always in time. */
const RINGS_LIT = [1, 1, 2, 3, 4, 6, 6] as const;
/** How many rings the barrel has: those, and the last one, which lights as the hold begins. */
export const RINGS = RINGS_LIT.reduce<number>((sum, n) => sum + n, 1);

/** How many beats after the muzzle it goes by the camera that waits outside. */
export const NEARS = 2;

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
  /** The arm moves, the eyes light, the vents open, and the outer doors begin to part. */
  readonly hand: number;
  readonly eyes: number;
  readonly vent: number;
  readonly doors: number;
  /** When each ring lights. */
  readonly rings: readonly number[];
  /** Everything goes quiet; it is fired; it leaves the muzzle; it goes by the camera outside. */
  readonly hush: number;
  readonly fire: number;
  readonly muzzle: number;
  readonly by: number;
  /** Its thrusters go out and it begins to tip over; the air begins to burn round it; it goes into the cloud, and is out under it. */
  readonly tip: number;
  readonly burn: number;
  readonly cloud: number;
  readonly clear: number;
  /** Its feet are under it and its thrusters burn against the fall; and the picture is cut, just before it touches. */
  readonly brake: number;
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
  // The rails wait for the words, by whole beats, but the last of them may run on a little into what comes then.
  for (let i = 0; spoken() < wordsEnd - time.wordsOn * beat; i++)
    beats[PATIENT[i % PATIENT.length]] += 1;
  let at = 0;
  const shots = {} as Record<ShotName, Span>;
  for (const name of SHOTS) {
    shots[name] = { from: at, to: at + beats[name] * beat };
    at = shots[name].to;
  }
  const into = (name: ShotName, share: number): number => shots[name].from + share * beat;
  /** The half beat nearest to so far into a shot, so that what a long look shows is spread out in it. */
  const spread = (name: ShotName, share: number): number =>
    into(name, Math.max(0.5, Math.round(beats[name] * share * 2) / 2));
  return {
    beat,
    shots,
    touch: shots.stand.from,
    lockLeft: spread('clamps', 0.33),
    lockRight: spread('clamps', 0.7),
    hand: spread('eyes', 0.18),
    eyes: spread('eyes', 0.64),
    vent: spread('doors', 0.25),
    doors: spread('doors', 0.5),
    rings: ringTimes(shots.rails.from, shots.hold.from),
    hush: shots.hold.from,
    fire: shots.pass.from,
    muzzle: into('out', time.muzzleAt),
    by: into('out', time.muzzleAt + NEARS),
    tip: into('over', time.tipAt),
    burn: into('air', time.burnAt),
    cloud: into('air', time.cloudAt),
    clear: into('under', time.clearAt),
    brake: into('under', time.brakeAt),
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
  SHOTS.find((name) => ms < shots[name].to) ?? 'under';

/** How many rings are lit at `ms`, with the share of the next one's wait that has passed. 0 before the first. */
export function ringsLit(ms: number, { rings }: Cues): number {
  const next = rings.findIndex((at) => ms < at);
  if (next === 0) return 0;
  if (next < 0) return rings.length + (ms - rings[rings.length - 1]) / 1000;
  return next + (ms - rings[next - 1]) / (rings[next] - rings[next - 1]);
}

/** The still pictures that tell the same story to one who asked for less motion. */
export const STILLS = ['stand', 'eyes', 'rails', 'out', 'over', 'under'] as const;
export type StillName = (typeof STILLS)[number];

/** A picture that does not move: which shot it is of, and the moment it shows. */
export interface Still {
  readonly name: StillName;
  readonly ms: number;
}

/** Which still picture is up at `ms`. */
export function stillAt(ms: number, { shots, muzzle, by, clear, brake }: Cues): Still {
  const { over } = shots;
  if (ms < shots.eyes.from) return { name: 'stand', ms: shots.clamps.to };
  if (ms < shots.doors.from) return { name: 'eyes', ms: shots.eyes.to };
  if (ms < shots.pass.from) return { name: 'rails', ms: shots.hold.from };
  if (ms < over.from) return { name: 'out', ms: mix(muzzle, by, 0.78) };
  if (ms < shots.under.from) return { name: 'over', ms: over.from + (over.to - over.from) * 0.8 };
  return { name: 'under', ms: clear + (brake - clear) * 0.55 };
}
