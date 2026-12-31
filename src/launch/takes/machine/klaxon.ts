import { dirt } from '../../desk';
import type { Note, Own } from '../../score';
import { filter, gainOf, hzOf, shape, tone } from '../../sources';
import { held } from '../../writing';

/**
 * A horn on a wall, and not a synth's note: a saw torn by a plate that slaps shut many times a
 * second, driven, through a steel throat. Torn slower it stutters, and faster it sings. The throat
 * lets out its third partial, which leaves it hollow, and has to be narrow: the fifth is a major third.
 */
const horn =
  (pitches: readonly number[]): Own =>
  ({ context, out, noise }, at, long, vel, look) => {
    const end = at + long;
    const gain = shape({ context, out, noise }, at, long, vel * look.horn, 0.012, long * 0.22);
    const throat = filter(context, gain, 'bandpass', look.hornHz, look.hornBite);
    const plate = gainOf(
      context,
      dirt(context, throat, look.hornDrive, true),
      1 - look.hornTorn / 2,
    );
    const slap = context.createGain();
    slap.gain.value = look.hornTorn / 2;
    slap.connect(plate.gain);
    tone(context, slap, 'sawtooth', look.hornTornHz, at, end);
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
