import type { Tuning } from '../config/tuning';
import { SILENT } from '../game/synth';
import type { Note, Voice } from './score';

/** What a voice plays into, and the noise it may use. */
export interface Desk {
  readonly context: BaseAudioContext;
  readonly out: AudioNode;
  readonly noise: AudioBuffer;
}

const hzOf = (pitch: number): number => 440 * 2 ** ((pitch - 69) / 12);

/** An envelope into the desk: up in `rise`, held, and down to silence at the end. All in seconds. */
export function shape(
  { context, out }: Desk,
  at: number,
  long: number,
  level: number,
  rise: number,
  fall: number,
): GainNode {
  const gain = context.createGain();
  const top = at + Math.min(rise, long * 0.5);
  const hold = Math.max(top, at + long - fall);
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(level, top);
  gain.gain.setValueAtTime(level, hold);
  gain.gain.exponentialRampToValueAtTime(SILENT, at + long);
  gain.gain.setValueAtTime(0, at + long);
  gain.connect(out);
  return gain;
}

/** One oscillator into `to`, which lets go of everything after it once it ends. */
export function tone(
  context: BaseAudioContext,
  to: AudioNode,
  type: OscillatorType,
  hz: number,
  at: number,
  end: number,
  cents = 0,
): OscillatorNode {
  const source = context.createOscillator();
  source.type = type;
  source.frequency.setValueAtTime(hz, at);
  source.detune.value = cents;
  source.connect(to);
  source.start(at);
  source.stop(end + 0.03);
  source.onended = () => source.disconnect();
  return source;
}

export function filter(
  context: BaseAudioContext,
  to: AudioNode,
  type: BiquadFilterType,
  hz: number,
  q = 0.7,
): BiquadFilterNode {
  const node = context.createBiquadFilter();
  node.type = type;
  node.frequency.value = hz;
  node.Q.value = q;
  node.connect(to);
  return node;
}

/** Noise into `to`, looped, from a place in it that `at` decides, so that no two are alike. */
export function hiss(
  { context, noise }: Desk,
  to: AudioNode,
  at: number,
  end: number,
): AudioBufferSourceNode {
  const source = context.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  source.connect(to);
  source.start(at, (at * 7.31) % noise.duration);
  source.stop(end + 0.03);
  source.onended = () => source.disconnect();
  return source;
}

type Play = (desk: Desk, at: number, long: number, hz: number, level: number) => void;

/** A great drum: a skin that drops in pitch, and the slap of the stick on it. */
const drum =
  (deep: number, ring: number, slap: number): Play =>
  (desk, at, _long, hz, level) => {
    const { context } = desk;
    const end = at + ring;
    const skin = shape(desk, at, ring, level, 0.003, ring * 0.97);
    const pitch = tone(context, skin, 'sine', hz * 2.6 * deep, at, end);
    pitch.frequency.exponentialRampToValueAtTime(hz * deep, at + 0.07);
    pitch.frequency.exponentialRampToValueAtTime(hz * 0.82 * deep, end);
    const stick = shape(desk, at, 0.09, level * slap, 0.002, 0.085);
    hiss(desk, filter(context, stick, 'bandpass', 900 * deep, 0.8), at, at + 0.09);
  };

/** Two saws a little apart behind a filter that opens and shuts: horns, or strings if it opens slowly. */
const horns =
  (rise: number, dark: number, open: number, apart: number): Play =>
  (desk, at, long, hz, level) => {
    const { context } = desk;
    const rings = long + 0.35;
    const gain = shape(desk, at, rings, level, rise, 0.4);
    const mute = filter(context, gain, 'lowpass', dark, 0.9);
    mute.frequency.setValueAtTime(dark, at);
    mute.frequency.linearRampToValueAtTime(open, at + rise * 2.2);
    mute.frequency.exponentialRampToValueAtTime(dark * 1.4, at + rings);
    for (const cents of [-apart, apart]) tone(context, mute, 'sawtooth', hz, at, at + rings, cents);
  };

/** The theme's voice: a saw and a softer note under it, that begins to sway once it is held. */
const lead: Play = (desk, at, long, hz, level) => {
  const { context } = desk;
  const rings = long + 0.25;
  const gain = shape(desk, at, rings, level, 0.02, Math.min(1.4, 0.2 + long * 0.55));
  const mute = filter(context, gain, 'lowpass', 1500 + hz, 0.8);
  const sway = context.createGain();
  sway.gain.setValueAtTime(0, at);
  sway.gain.setValueAtTime(0, at + 0.22);
  sway.gain.linearRampToValueAtTime(hz * 0.007, at + 0.6);
  tone(context, sway, 'sine', 5.4, at, at + rings);
  for (const [type, octave, cents] of [
    ['sawtooth', 1, -5],
    ['sawtooth', 1, 6],
    ['triangle', 0.5, 0],
  ] as const) {
    sway.connect(tone(context, mute, type, hz * octave, at, at + rings, cents).frequency);
  }
};

/** A plucked note, for the run: quick, and the higher it is the brighter. */
const pluck: Play = (desk, at, long, hz, level) => {
  const { context } = desk;
  const rings = long + 0.12;
  const gain = shape(desk, at, rings, level, 0.004, rings * 0.9);
  const mute = filter(context, gain, 'lowpass', 2600, 1.4);
  mute.frequency.setValueAtTime(900 + hz * 4, at);
  mute.frequency.exponentialRampToValueAtTime(300 + hz, at + rings);
  tone(context, mute, 'sawtooth', hz, at, at + rings, 4);
  tone(context, mute, 'square', hz, at, at + rings, -4);
};

const bell: Play = (desk, at, long, hz, level) => {
  for (const [times, share] of [
    [1, 1],
    [2.76, 0.28],
    [5.4, 0.1],
  ] as const) {
    const rings = long / Math.sqrt(times);
    tone(
      desk.context,
      shape(desk, at, rings, level * share, 0.005, rings * 0.98),
      'sine',
      hz * times,
      at,
      at + rings,
    );
  }
};

const PLAY: Readonly<Record<Voice, Play>> = {
  drum: drum(1, 0.62, 0.5),
  tom: drum(1.5, 0.26, 0.7),
  low: horns(0.09, 90, 420, 9),
  run: pluck,
  chord: horns(0.035, 420, 2300, 8),
  theme: lead,
  bell,
};
/** Which level each voice follows. */
const LEVEL = {
  ...{
    drum: 'drum',
    tom: 'drum',
    low: 'low',
    run: 'run',
    chord: 'chord',
    theme: 'theme',
    bell: 'run',
  },
} as const satisfies Record<Voice, keyof Tuning['launchMusic']>;

/** Plays one note, `at` in seconds on the audio clock. */
export function playNote(desk: Desk, note: Note, at: number, look: Tuning['launchMusic']): void {
  PLAY[note.voice](desk, at, note.ms / 1000, hzOf(note.pitch), note.vel * look[LEVEL[note.voice]]);
}

/** A large dark space, as noise that dies away over `seconds`. */
export function roomOf(context: BaseAudioContext, seconds: number): AudioBuffer {
  const length = Math.max(1, Math.round(context.sampleRate * seconds));
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let side = 0; side < 2; side++) {
    const samples = buffer.getChannelData(side);
    let dull = 0;
    for (let i = 0; i < length; i++) {
      // The high notes die first, as they do in a hall.
      const share = i / length;
      dull += (Math.random() * 2 - 1 - dull) * (0.55 - 0.42 * share);
      samples[i] = dull * (1 - share) ** 3.2 * Math.min(1, i / 400);
    }
  }
  return buffer;
}
