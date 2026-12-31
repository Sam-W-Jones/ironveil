import type { Note } from '../../score';
import { every, hit } from '../../writing';

/** How hard a small letter is struck, of what its capital is, and how much of a slap the figure's kicks have. */
const [SOFT, SLAP] = [0.6, 2.5];

/**
 * Drums as they look: a sign every `step` ms, K a kick, S a snare, X both at once, small letters
 * softer, and a dot a hole. The holes are the figure as much as the blows are. It goes round again
 * until `to`. The kicks are at `pitch`, or where the tuning has them.
 */
export const figure = (
  from: number,
  to: number,
  step: number,
  signs: string,
  vel: number,
  pitch?: number,
): readonly Note[] =>
  every(from, to, step, (at, i) => {
    const sign = signs[i % signs.length]!;
    const kind = sign.toLowerCase();
    const hard = sign === kind ? vel * SOFT : vel;
    return [
      ...('kx'.includes(kind) ? [hit('kick', at, hard, { click: SLAP, pitch })] : []),
      ...('sx'.includes(kind) ? [hit('snare', at, hard)] : []),
    ];
  });
