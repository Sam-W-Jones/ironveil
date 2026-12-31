import { dirt, eased } from '../../desk';
import type { Own, Ring } from '../../score';
import { filter, gainOf, glide, hiss, hzOf, shape, tone, type Outlet } from '../../sources';

/** Three voices only this take has: one chord that every ring opens further, a tone from far off, and the call. */

/** The same scale for a filter as the shared voices have: 0 lets nearly nothing out, 1 nearly all. */
const openHz = (open: number): number => 70 * 70 ** open;

/** A saw for each ear and one for both, none quite in tune, for each pitch, into `to`. */
function saws(
  { context }: Outlet,
  to: AudioNode,
  pitches: readonly number[],
  at: number,
  end: number,
): readonly OscillatorNode[] {
  const sides = context.createChannelMerger(2);
  sides.connect(to);
  return pitches.flatMap((pitch) =>
    (
      [
        [-10, [0]],
        [2, [0, 1]],
        [11, [1]],
      ] as const
    ).map(([cents, ears]) => {
      const saw = context.createOscillator();
      saw.type = 'sawtooth';
      saw.frequency.setValueAtTime(hzOf(pitch), at);
      saw.detune.value = cents;
      for (const ear of ears) saw.connect(sides, 0, ear);
      saw.start(at);
      saw.stop(end + 0.03);
      saw.onended = () => saw.disconnect();
      return saw;
    }),
  );
}

/** How far a ring throws the filter open, past where the chord then stands, and how much is left between two. */
const THROWN = 0.34;
const LEFT = [0.22, 0.5] as const;

/**
 * One chord, and no other. Each ring throws it open, and it falls back to a place a little further
 * up than the last: slow surges at first, and by the end a shiver. `whole` is how long the note
 * was written, in ms, and `from` when: a dark first ring has it begin late, so its times are
 * counted from its end.
 */
export const gates =
  (
    pitches: readonly number[],
    rings: readonly Ring[],
    [from, whole]: readonly [number, number],
    [shut, open]: readonly [number, number],
  ): Own =>
  (outlet, at, long, vel) => {
    const { context } = outlet;
    const end = at + long;
    const zero = end - (from + whole) / 1000;
    const gain = shape(outlet, at, long, (1.5 * vel) / Math.sqrt(pitches.length), 0.004, 0.05);
    const swell = gainOf(context, gain, 0);
    const mute = filter(context, swell, 'lowpass', openHz(shut), 1.3);
    for (const { at: ms, ms: gap, share } of rings) {
      const when = zero + ms / 1000;
      if (when < at - 0.001) continue;
      const stands = shut + (open - shut) * share ** 1.2;
      const loud = 0.3 + 0.7 * share ** 1.5;
      const held = when + Math.min(0.045, (gap / 1000) * 0.3);
      const back = (gap / 1000) * 0.28;
      mute.frequency.setTargetAtTime(openHz(stands + THROWN * (1 - share / 2)), when, 0.007);
      mute.frequency.setTargetAtTime(openHz(stands), held, back);
      swell.gain.setTargetAtTime(loud, when, 0.007);
      swell.gain.setTargetAtTime(loud * (LEFT[0] + (LEFT[1] - LEFT[0]) * share), held, back);
    }
    saws(outlet, mute, pitches, at, end);
  };

/** How much wind there is in a tone from far off, and how far it sags while it lasts, as a share of its pitch. */
const [WIND, SAG] = [6, 0.994];

/** One tone and the wind round it, that comes from nowhere and goes back there. */
export const far =
  (pitch: number, rise = 0.5): Own =>
  (outlet, at, long, vel) => {
    const { context } = outlet;
    const end = at + long;
    const gain = shape(outlet, at, long, vel, long * rise, long * (0.95 - rise));
    const sides = context.createChannelMerger(2);
    sides.connect(gain);
    const hz = hzOf(pitch);
    // Three so near each other that they part and meet in seconds. The middle one is in both ears,
    // or the other two would put each other out on a single speaker.
    for (const [off, ears] of [
      [-0.3, [0]],
      [0, [0, 1]],
      [0.37, [1]],
    ] as const) {
      const level = context.createGain();
      level.gain.value = 0.32;
      for (const ear of ears) level.connect(sides, 0, ear);
      glide(
        tone(context, level, 'sine', hz + off, at, end).frequency,
        hz + off,
        hz * SAG + off,
        at,
        end,
      );
    }
    const wind = filter(context, gainOf(context, gain, WIND), 'bandpass', hz, 14);
    glide(wind.frequency, hz, hz * SAG, at, end);
    hiss(outlet, wind, at, end);
  };

/** How long the call takes to slide from a note to the next, and to open on each, in seconds. */
const [SLIP, OPENS] = [0.05, 0.11];

/** The call: brass that slides from one note into the next and opens on each. Its line is as a lead's is. */
export const call =
  (line: readonly (readonly [after: number, pitch: number])[]): Own =>
  (outlet, at, long, vel) => {
    const { context } = outlet;
    const end = at + long;
    const gain = shape(outlet, at, long, vel * eased(1.8), 0.03, Math.min(0.9, long * 0.3));
    const mute = filter(context, dirtInto(outlet, gain), 'lowpass', openHz(0.35), 1.2);
    const all = saws(outlet, mute, [line[0]![1], line[0]![1] - 12], at, end);
    line.forEach(([after, pitch], i) => {
      const when = at + after / 1000;
      mute.frequency.setTargetAtTime(openHz(0.86), when, OPENS);
      mute.frequency.setTargetAtTime(openHz(0.62), when + OPENS * 3, 0.5);
      if (i === 0) return;
      mute.frequency.setTargetAtTime(openHz(0.4), when - 0.09, 0.03);
      all.forEach(({ frequency }, j) =>
        frequency.setTargetAtTime(hzOf(pitch - (j > 2 ? 12 : 0)), when, SLIP),
      );
    });
  };
const dirtInto = ({ context }: Outlet, to: AudioNode): AudioNode =>
  dirt(context, to, 1.8 * 0.5, true);
