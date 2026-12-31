import type { Note } from '../../score';
import { every } from '../../writing';

type Of<V extends Note['voice']> = Omit<Extract<Note, { voice: V }>, 'voice' | 'at' | 'vel'>;

/** The drums. hit() in writing.ts takes only what all of them share, and these need the rest. */
export const kick = (at: number, vel: number, more: Of<'kick'> = {}): Note => ({
  ...{ ...more, voice: 'kick', at, vel },
});
export const snare = (at: number, vel: number, more: Of<'snare'> = {}): Note => ({
  ...{ ...more, voice: 'snare', at, vel },
});

/** How hard a small letter is struck, of what its capital is, and how much of a slap the figure's kicks have. */
const [SOFT, SLAP] = [0.6, 2.5];

/**
 * Drums as they look: a sign every `step` ms, K a kick, S a snare, X both at once, small letters
 * softer, and a dot a hole. The holes are the figure as much as the blows are. It goes round again
 * until `to`.
 */
export const figure = (
  from: number,
  to: number,
  step: number,
  signs: string,
  vel: number,
): readonly Note[] =>
  every(from, to, step, (at, i) => {
    const sign = signs[i % signs.length]!;
    const kind = sign.toLowerCase();
    const hard = sign === kind ? vel * SOFT : vel;
    return [
      ...('kx'.includes(kind) ? [kick(at, hard, { click: SLAP })] : []),
      ...('sx'.includes(kind) ? [snare(at, hard)] : []),
    ];
  });
