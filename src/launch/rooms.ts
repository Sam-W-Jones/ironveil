import { createRng } from '../sim/rng';

/**
 * The noise, the metal and the two rooms the launch's music is made with. They are worked out
 * sample by sample as a launch begins, so all of them draw on one stretch of noise.
 */

/** Two seconds of noise, different in each ear, so that whatever is made of it is wide. */
export function wideNoise(context: BaseAudioContext): AudioBuffer {
  const { sampleRate } = context;
  const buffer = context.createBuffer(2, sampleRate * 2, sampleRate);
  for (const side of [0, 1]) {
    const samples = buffer.getChannelData(side);
    const rng = createRng(side + 1);
    for (let i = 0; i < samples.length; i++) samples[i] = rng.next() * 2 - 1;
  }
  return buffer;
}

/** The six square tones of the metal, in Hz: they agree on nothing. */
const TIN = [811, 1187, 1493, 2119, 2741, 3533] as const;

/** Thin metal, for the hats: those tones, and a little noise. */
export function tinOf(noise: AudioBuffer, context: BaseAudioContext): AudioBuffer {
  const { sampleRate: rate } = context;
  const buffer = context.createBuffer(1, Math.round(rate * 0.4), rate);
  const samples = buffer.getChannelData(0);
  const hiss = noise.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = hiss[i] * 0.45;
  for (const hz of TIN) {
    const step = (hz * 2) / rate;
    for (let i = 0; i < samples.length; i++) samples[i] += (i * step) & 1 ? -0.125 : 0.125;
  }
  return buffer;
}

/** How much of what is new a filter that shuts at `hz` lets in with each sample. */
const letIn = (hz: number, rate: number): number => 1 - Math.exp((-2 * Math.PI * hz) / rate);

/** A great dark space: it dies away over `seconds`, its top long before the rest, and has no deep bass to blur. */
export function darkRoom(
  noise: AudioBuffer,
  context: BaseAudioContext,
  seconds: number,
  hz: number,
): AudioBuffer {
  return roomOf(noise, context, seconds, (share, i, rate) => ({
    // Up over 18 ms, as nothing in so large a space comes back at once, and down by 60 dB.
    level: Math.exp(-6.9 * share) * Math.min(1, i / (rate * 0.018)),
    top: letIn(hz * (1 - 0.8 * Math.sqrt(share)), rate),
    deep: letIn(110, rate),
  }));
}

/** A small hard room that is nearly as loud as ever until it is cut off. */
export function shortRoom(
  noise: AudioBuffer,
  context: BaseAudioContext,
  seconds: number,
  hz: number,
): AudioBuffer {
  return roomOf(noise, context, seconds, (share, i, rate) => ({
    level: (1 - 0.5 * share) * Math.min(1, (seconds * rate - i) / (rate * 0.008)),
    top: letIn(hz, rate),
    deep: letIn(140, rate),
  }));
}

/** What a room is like at one moment after a sound in it: how loud, and what its filters let through. */
type Fade = (
  share: number,
  i: number,
  rate: number,
) => { readonly level: number; readonly top: number; readonly deep: number };

/** What it is like is asked for this often, in samples: a room does not change faster than that. */
const EVERY = 32;

function roomOf(
  noise: AudioBuffer,
  context: BaseAudioContext,
  seconds: number,
  fade: Fade,
): AudioBuffer {
  const { sampleRate: rate } = context;
  const length = Math.max(EVERY, Math.round(rate * seconds));
  const buffer = context.createBuffer(2, length, rate);
  for (const side of [0, 1]) {
    const samples = buffer.getChannelData(side);
    // The other ear's noise, so that a room is not the noise that rings in it.
    const white = noise.getChannelData(1 - side);
    let [first, second, under] = [0, 0, 0];
    for (let from = 0; from < length; from += EVERY) {
      const { level, top, deep } = fade(from / length, from, rate);
      for (let i = from; i < Math.min(length, from + EVERY); i++) {
        first += (white[i % white.length] - first) * top;
        second += (first - second) * top;
        under += (second - under) * deep;
        samples[i] = (second - under) * level;
      }
    }
  }
  return buffer;
}
