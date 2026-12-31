import { dirt } from '../../desk';
import type { Note, Own } from '../../score';
import { filter, gainOf, hzOf, shape, tone } from '../../sources';
import { held } from '../../writing';

/** How often the horn's plate slaps shut in a second, and how far: slower and it stutters, faster and it sings. */
const [SLAPS, DEPTH] = [31, 0.75];
/** The horn's throat lets out what lies round the third partial, which leaves it hollow. */
const [THROAT, NARROW] = [460, 1.3];
const [LOUD, PUSH] = [0.62, 5];

/** A horn on a wall, and not a synth's note: a saw torn many times a second, driven, through a steel throat. */
const horn =
  (pitches: readonly number[]): Own =>
  ({ context, out, noise }, at, long, vel) => {
    const end = at + long;
    const gain = shape({ context, out, noise }, at, long, vel * LOUD, 0.012, long * 0.22);
    const throat = filter(context, gain, 'bandpass', THROAT, NARROW);
    const plate = gainOf(context, dirt(context, throat, PUSH, true), 1 - DEPTH / 2);
    const slap = context.createGain();
    slap.gain.value = DEPTH / 2;
    slap.connect(plate.gain);
    tone(context, slap, 'sawtooth', SLAPS, at, end);
    for (const pitch of pitches) tone(context, plate, 'sawtooth', hzOf(pitch), at, end);
  };

/** The alarm, on one of its two notes, or on both at once when it has jammed. */
export const klaxon = (
  at: number,
  ms: number,
  vel: number,
  pitches: readonly number[],
  room = 0,
): Note => held('own', at, ms, vel, { pitches, room, make: horn(pitches) });
