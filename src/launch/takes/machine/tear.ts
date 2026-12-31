import { dirt } from '../../desk';
import type { Note, Own } from '../../score';
import { filter, gainOf, glide, hiss, hzOf, shape, tone } from '../../sources';
import { held } from '../../writing';

/** The share of its length in which its filter falls, before it opens again. */
const FALL = 0.4;

const torn =
  (pitches: readonly number[], [slow, fast]: readonly [number, number]): Own =>
  (outlet, at, long, vel, look) => {
    const { context } = outlet;
    const end = at + long;
    const gain = shape(outlet, at, long, vel * look.tear, 0.003, 0.02);
    const { tearHz, tearDullHz, tearEdgeHz, tearTorn: depth } = look;
    const mute = filter(context, gain, 'lowpass', tearHz, 0.8);
    glide(mute.frequency, tearHz, tearDullHz, at, at + long * FALL);
    mute.frequency.exponentialRampToValueAtTime(tearEdgeHz, end);
    // A saw upside down, twice over: each tear is a blow that falls away, and not a swell.
    const twice = gainOf(context, dirt(context, mute, look.tearDrive, true), 1 - depth / 2);
    const once = gainOf(context, twice, 1 - depth / 2);
    const edge = context.createGain();
    edge.gain.value = -depth / 2;
    edge.connect(once.gain);
    edge.connect(twice.gain);
    glide(tone(context, edge, 'sawtooth', slow, at, end).frequency, slow, fast, at, end);
    hiss(outlet, gainOf(context, once, look.tearAir), at, end);
    const low = gainOf(context, once, look.tearNotes);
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
