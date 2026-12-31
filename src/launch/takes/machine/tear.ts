import { dirt } from '../../desk';
import type { Note, Own } from '../../score';
import { filter, gainOf, glide, hiss, hzOf, shape, tone } from '../../sources';
import { held } from '../../writing';

/** The filter falls from the first of these to the second in this share of its length, and opens to the third, in Hz. */
const [BRIGHT, DULL, EDGE, FALL] = [5200, 1000, 2800, 0.4];
/** How far it is driven, how much of it is air, how much the notes, and how deep it is torn. */
const [PUSH, AIR, NOTES, DEPTH] = [7, 0.45, 0.5, 0.9];
const LOUD = 0.6;

const torn =
  (pitches: readonly number[], [slow, fast]: readonly [number, number]): Own =>
  (outlet, at, long, vel) => {
    const { context } = outlet;
    const end = at + long;
    const gain = shape(outlet, at, long, vel * LOUD, 0.003, 0.02);
    const mute = filter(context, gain, 'lowpass', BRIGHT, 0.8);
    glide(mute.frequency, BRIGHT, DULL, at, at + long * FALL);
    mute.frequency.exponentialRampToValueAtTime(EDGE, end);
    // A saw upside down, twice over: each tear is a blow that falls away, and not a swell.
    const twice = gainOf(context, dirt(context, mute, PUSH, true), 1 - DEPTH / 2);
    const once = gainOf(context, twice, 1 - DEPTH / 2);
    const edge = context.createGain();
    edge.gain.value = -DEPTH / 2;
    edge.connect(once.gain);
    edge.connect(twice.gain);
    glide(tone(context, edge, 'sawtooth', slow, at, end).frequency, slow, fast, at, end);
    hiss(outlet, gainOf(context, once, AIR), at, end);
    const low = gainOf(context, once, NOTES);
    for (const pitch of pitches) tone(context, low, 'sawtooth', hzOf(pitch), at, end);
  };

/**
 * What is left of the shot: air and low notes, torn so many times a second at first and so many at
 * last, as whatever goes by outside goes by ever faster. It does not die away: it is cut.
 */
export const tear = (
  at: number,
  ms: number,
  vel: number,
  pitches: readonly number[],
  times: readonly [slow: number, fast: number],
): Note => held('own', at, ms, vel, { pitches, make: torn(pitches, times) });
