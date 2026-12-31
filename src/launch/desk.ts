import type { Tuning } from '../config/tuning';
import { darkRoom, shortRoom, wideNoise } from './rooms';
import type { Bus, Choke } from './score';
import { filter, gainOf } from './sources';

type Look = Tuning['launchMusic'];

/**
 * What the music plays into. Three buses: the drums, the bass voices and the held ones. The last
 * two dip with each kick, the first two are driven, and all of them give something to a dark
 * room. Then the whole of it can be shut in a few milliseconds, sliding down as a tape does, and
 * last comes a ceiling it cannot go through.
 */
export interface Desk {
  readonly context: BaseAudioContext;
  /** Noise in both ears, each its own. */
  readonly noise: AudioBuffer;
  readonly buses: Readonly<Record<Bus, AudioNode>>;
  /** More of the dark room for one note, and the short room that is cut off, for the snare. */
  readonly room: AudioNode;
  readonly gate: AudioNode;
  /** Pushes what is not a drum down, `depth` from 0 to 1, for a kick at `at`. */
  dip(at: number, depth: number): void;
  /** Shuts the music, or most of it, and lets it back. Both in seconds on the audio clock. */
  choke(at: number, long: number, choke: Pick<Choke, 'left' | 'slide'>): void;
  /** Cuts off every voice there is, and opens whatever was shut for what comes after it. The room rings on. */
  cut(at: number): void;
}

/** A curve for a WaveShaper: `f` of -1 to 1. */
function curveOf(f: (x: number) => number, points = 2049): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(points);
  for (let i = 0; i < points; i++) curve[i] = f((i / (points - 1)) * 2 - 1);
  return curve;
}

/** The distortion everything here shares: round at first, and square once it is driven past it. */
const STEEP = 3;
const DIRT = curveOf((x) => Math.tanh(x * STEEP));
/** What goes into the last curve is this many times too quiet, so that it has room to be too loud. */
const HEAD = 4;
/** Up to here nothing is changed, and from here on it is rounded off under 1. */
const KNEE = 0.62;
const CEILING = curveOf((x) => {
  const loud = Math.abs(x) * HEAD;
  const over = Math.max(0, loud - KNEE) / (1 - KNEE);
  return Math.sign(x) * (Math.min(loud, KNEE) + (1 - KNEE) * Math.tanh(over));
}, 8193);

/** A bus at full drive goes into it this many times too loud. A voice has a value of its own. */
const MOST = 8;

/** How many times too loud something `drive` driven goes into the distortion, from 0 to 1. */
export const pushOf = (drive: number, most: number): number => 1 + (most - 1) * drive * drive;

/** What a gain before the distortion must be for something to go in `times` too loud. */
export const pushed = (times: number): number => times / STEEP;

/** The distortion, into `to`: what it gives back is the gain before it, `times` too loud to begin with. */
export function dirt(
  context: BaseAudioContext,
  to: AudioNode,
  times: number,
  smooth: boolean,
): GainNode {
  const shaper = context.createWaveShaper();
  shaper.curve = DIRT;
  // Made at twice the rate, where it lasts: what it adds past the top of hearing would fold back.
  shaper.oversample = smooth ? '2x' : 'none';
  shaper.connect(to);
  return gainOf(context, shaper, pushed(times));
}

/** What a voice driven `times` too loud is turned down by, so that it stays about as loud. */
export const eased = (times: number): number => 0.6 / Math.tanh(0.6 * times);

export function deskOf(context: BaseAudioContext, to: AudioNode, look: Look): Desk {
  const noise = wideNoise(context);
  // From the end to the beginning, as each needs what it plays into.
  const volume = gainOf(context, to, look.volume);
  const ceiling = context.createWaveShaper();
  ceiling.curve = CEILING;
  ceiling.connect(volume);
  const shut = gainOf(context, ceiling, 1 / HEAD);
  const tape = context.createDelay(1);
  tape.connect(shut);

  const lowTone = filter(context, tape, 'lowpass', look.toneLow, 0.5);
  const highTone = filter(context, tape, 'lowpass', look.toneHigh, 0.5);
  const duckHigh = gainOf(context, highTone, 1);
  const driven = (out: AudioNode, drive: number): GainNode => {
    const times = pushOf(drive, MOST);
    return dirt(context, gainOf(context, out, eased(times)), times, true);
  };
  const drums = driven(filter(context, tape, 'lowpass', look.toneDrums, 0.5), look.driveDrums);
  const duckLow = gainOf(context, driven(lowTone, look.driveLow), 1);

  // The room dips with the held voices, or a kick would drown in what it set ringing.
  const convolver = context.createConvolver();
  convolver.buffer = darkRoom(noise, context, look.roomS, look.roomHz);
  convolver.connect(gainOf(context, duckHigh, look.room));
  const gate = context.createConvolver();
  gate.buffer = shortRoom(noise, context, look.gateMs / 1000, look.gateHz);
  gate.connect(gainOf(context, drums, look.gate));

  const bus = (into: AudioNode, room: number): GainNode => {
    const node = gainOf(context, into, 1);
    if (room > 0) node.connect(gainOf(context, convolver, room));
    return node;
  };
  const open = (): Record<Bus, GainNode> => ({
    drums: bus(drums, look.roomDrums),
    low: bus(duckLow, look.roomLow),
    high: bus(duckHigh, look.roomHigh),
  });
  let buses = open();
  return {
    ...{ context, noise, room: convolver, gate },
    get buses() {
      return buses;
    },
    dip: (at, depth) => {
      const deep = Math.min(1, depth * look.dip);
      for (const [{ gain }, share] of [
        [duckLow, 1],
        [duckHigh, look.dipHigh],
      ] as const) {
        gain.setTargetAtTime(1 - deep * share, at, 0.003);
        gain.setTargetAtTime(1, at + look.dipHoldMs / 1000, look.dipBackMs / 1000);
      }
    },
    choke: (at, long, { left = 0, slide = 0 }) => {
      const { gain } = shut;
      const slid = Math.min(slide / 1000, long * 0.8);
      const fade = slid > 0 ? slid / 5 : look.chokeMs / 3000;
      if (slid > 0) {
        // Tape that is stopped by hand: read ever later, until it stands still.
        const { delayTime } = tape;
        const points = Float32Array.from({ length: 33 }, (_, i) => (slid / 2) * (i / 32) ** 2);
        delayTime.setValueCurveAtTime(points, at, slid);
        delayTime.setValueAtTime(0, at + slid + 0.02);
      }
      gain.setTargetAtTime(left / HEAD, at + slid * 0.35, fade);
      if (slid > 0) gain.setTargetAtTime(left / HEAD, at + slid, 0.003);
      const back = look.backMs / 1000;
      gain.setTargetAtTime(1 / HEAD, at + long - back, back / 4);
    },
    cut: (at) => {
      for (const { gain } of Object.values(buses)) gain.setTargetAtTime(0, at, look.chokeMs / 3000);
      buses = open();
      shut.gain.cancelScheduledValues(at);
      shut.gain.setTargetAtTime(1 / HEAD, at, 0.001);
    },
  };
}
