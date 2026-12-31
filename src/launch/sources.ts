import { SILENT } from '../game/synth';

/** What every sound of the launch is made of: envelopes, tones, noise, filters and struck metal. */

/** What a sound plays into, and the noise it may use. */
export interface Outlet {
  readonly context: BaseAudioContext;
  readonly out: AudioNode;
  readonly noise: AudioBuffer;
}

export const hzOf = (pitch: number): number => 440 * 2 ** ((pitch - 69) / 12);

/** An envelope into the outlet: up in `rise`, held, and down to silence at the end. All in seconds. */
export function shape(
  { context, out }: Outlet,
  at: number,
  long: number,
  level: number,
  rise: number,
  fall: number,
): GainNode {
  const gain = context.createGain();
  const top = at + Math.min(rise, long * 0.98);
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
  to: AudioNode | AudioParam,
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
  // A node or a value of one: the browser takes both, but its types list them apart.
  source.connect(to as AudioNode);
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

export function gainOf(
  context: BaseAudioContext,
  to: AudioNode | AudioParam,
  level: number,
): GainNode {
  const node = context.createGain();
  node.gain.value = level;
  // As in `tone`.
  node.connect(to as AudioNode);
  return node;
}

/** Moves a value from one to another as the ear hears it, by equal steps of pitch or of level. */
export function glide(param: AudioParam, from: number, to: number, at: number, end: number): void {
  param.setValueAtTime(Math.max(from, SILENT), at);
  if (from !== to) param.exponentialRampToValueAtTime(Math.max(to, SILENT), end);
}

/** Noise into `to`, looped, from a place in it that `at` decides, so that no two are alike. */
export function hiss(
  { context, noise }: Pick<Outlet, 'context' | 'noise'>,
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

/**
 * Struck metal: one note bent by another it does not agree with, `ratio` times as fast. It is
 * struck bright and rough, `index` strong, and dulls long before it is silent.
 */
export function struck(
  outlet: Outlet,
  at: number,
  long: number,
  hz: number,
  level: number,
  ratio: number,
  index: number,
): void {
  const { context } = outlet;
  const end = at + long;
  const gain = shape(outlet, at, long, level, 0.0015, long * 0.985);
  const note = tone(context, gain, 'sine', hz, at, end);
  const bend = context.createGain();
  bend.connect(note.frequency);
  glide(bend.gain, hz * ratio * index, hz * ratio * index * 0.04, at, at + long * 0.6);
  // It sags a little as it is hit, as a thick plate does.
  note.frequency.exponentialRampToValueAtTime(hz * 0.985, end);
  tone(context, bend, 'sine', hz * ratio, at, end);
}
