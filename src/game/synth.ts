import type { Tuning } from '../config/tuning';

/**
 * Placeholder sounds made with the Web Audio API (plan, task 10), from
 * nothing but oscillators, a buffer of noise, filters and gains.
 */

/** Exponential fades cannot reach 0, so they end here: -80 dB, silence. */
export const SILENT = 0.0001;

/** The look of one sound: one of the sound groups in soundTuning.ts, or an arm's sound in parts.json. */
export interface SoundLook {
  readonly volume: number;
  readonly hz: number;
  readonly ms: number;
  readonly drop: number;
  readonly noise: number;
}

/** What a sound made outside the game's own cues needs: where it goes, and the noise and fades the others use. */
export interface SoundBench {
  readonly context: BaseAudioContext;
  /** The effects' volume, under the master volume and the mute. */
  readonly out: AudioNode;
  /** The music's volume, for a piece of its own, under the same. */
  readonly score: AudioNode;
  readonly noise: AudioBuffer;
  readonly attackS: number;
  readonly noiseCutoff: number;
}

/** A second of white noise, for the hiss in each sound. */
export function makeNoise(context: BaseAudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  return buffer;
}

/**
 * Plays one sound into `out`, starting now: a `wave` tone sliding from hz to
 * hz × drop, and hiss muffled above noiseCutoff × hz, mixed by `noise`. Both
 * fade in over `attackS` and out by the end of the sound.
 */
export function playSound(
  context: BaseAudioContext,
  out: AudioNode,
  noise: AudioBuffer,
  look: SoundLook,
  wave: OscillatorType,
  attackS: number,
  noiseCutoff: number,
): void {
  const start = context.currentTime;
  const end = start + look.ms / 1000;
  const envelope = context.createGain();
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(look.volume, start + Math.min(attackS, look.ms / 2000));
  envelope.gain.exponentialRampToValueAtTime(SILENT, end);
  envelope.connect(out);

  const tone = context.createOscillator();
  tone.type = wave;
  tone.frequency.setValueAtTime(look.hz, start);
  tone.frequency.exponentialRampToValueAtTime(look.hz * look.drop, end);
  const toneLevel = context.createGain();
  toneLevel.gain.value = 1 - look.noise;
  tone.connect(toneLevel).connect(envelope);

  const hiss = context.createBufferSource();
  hiss.buffer = noise;
  const muffle = context.createBiquadFilter();
  muffle.type = 'lowpass';
  muffle.frequency.value = look.hz * noiseCutoff;
  const hissLevel = context.createGain();
  hissLevel.gain.value = look.noise;
  hiss.connect(muffle).connect(hissLevel).connect(envelope);

  tone.start(start);
  tone.stop(end);
  // From a random point in the noise, so no two hisses are the same.
  hiss.start(start, Math.random() * Math.max(0, noise.duration - look.ms / 1000));
  hiss.stop(end);
  // Once silent, it leaves the graph, and the browser can let it go.
  tone.onended = () => envelope.disconnect();
}

/**
 * The looping low drone: two sawtooth voices a few cents apart, so they beat
 * slowly, through a low-pass filter whose cutoff a slow sine wobbles.
 */
export class Drone {
  private readonly low: OscillatorNode;
  private readonly high: OscillatorNode;
  private readonly filter: BiquadFilterNode;
  private readonly wobble: OscillatorNode;
  private readonly depth: GainNode;
  private readonly level: GainNode;

  constructor(context: AudioContext, out: AudioNode) {
    this.level = context.createGain();
    this.level.gain.value = 0;
    this.level.connect(out);
    this.filter = context.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.connect(this.level);
    this.low = context.createOscillator();
    this.high = context.createOscillator();
    for (const voice of [this.low, this.high]) {
      voice.type = 'sawtooth';
      voice.connect(this.filter);
      voice.start();
    }
    this.wobble = context.createOscillator();
    this.depth = context.createGain();
    this.wobble.connect(this.depth).connect(this.filter.frequency);
    this.wobble.start();
  }

  /** Follows the drone's tuning, easing each change in over about `smoothS`, so none clicks. */
  update(look: Tuning['drone'], now: number, smoothS: number): void {
    ease(this.level.gain, look.volume, now, smoothS);
    ease(this.low.frequency, look.hz, now, smoothS);
    ease(this.high.frequency, look.hz, now, smoothS);
    ease(this.high.detune, look.detuneCents, now, smoothS);
    ease(this.filter.frequency, look.cutoffHz, now, smoothS);
    ease(this.depth.gain, look.wobbleDepthHz, now, smoothS);
    ease(this.wobble.frequency, look.wobbleHz, now, smoothS);
  }
}

/** The values each eased parameter was last sent toward, so an unchanged one is left alone. */
const targets = new WeakMap<AudioParam, number>();

/** Moves a parameter toward `value`, about two thirds of the way in `smoothS`; at once if that is 0. */
export function ease(param: AudioParam, value: number, now: number, smoothS: number): void {
  if (targets.get(param) === value) return;
  targets.set(param, value);
  if (smoothS > 0) param.setTargetAtTime(value, now, smoothS);
  else param.setValueAtTime(value, now);
}
