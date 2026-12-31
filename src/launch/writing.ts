import type { Note, Ring, Voice } from './score';

/** Small helps for writing a take: single notes, rows of them, and values that grow over a row. */

type Blow = 'kick' | 'snare' | 'hat' | 'metal';
type Rest<V extends Voice, K extends string = 'voice' | 'at' | 'ms' | 'vel'> =
  Extract<Note, { voice: V }> extends infer N ? Omit<N, K> : never;

/** A note that lasts: which voice, when, for how long, how hard, and what else that voice needs. */
export const held = <V extends Exclude<Voice, Blow>>(
  voice: V,
  at: number,
  ms: number,
  vel: number,
  more: Rest<V>,
): Note => ({ ...more, voice, at, ms, vel }) as unknown as Note;

/** A blow, which rings for as long as the tuning says unless `ms` is among the rest. */
export const hit = <V extends Exclude<Blow, 'metal'>>(
  voice: V,
  at: number,
  vel: number,
  more: Partial<Rest<V, 'voice' | 'at' | 'vel'>> = {},
): Note => ({ ...more, voice, at, vel }) as unknown as Note;

/** Struck metal, which has a pitch. */
export const clang = (
  at: number,
  vel: number,
  pitch: number,
  more: Partial<Rest<'metal', 'voice' | 'at' | 'vel' | 'pitch'>> = {},
): Note => ({ ...more, voice: 'metal', at, vel, pitch });

/** From one value to another by a share from 0 to 1. A `bend` over 1 keeps it low for longer. */
export const grow = (from: number, to: number, share: number, bend = 1): number =>
  from + (to - from) * Math.min(1, Math.max(0, share)) ** bend;

type Made = Note | readonly Note[] | null;
const listOf = (made: Made): readonly Note[] =>
  made === null ? [] : 'voice' in made ? [made] : made;

/**
 * A note or some for every `step` ms from `from` until before `to`. `make` is told when, which
 * one it is, and how far along the row it is, from 0 to 1. It may leave one out with null.
 */
export function every(
  from: number,
  to: number,
  step: number,
  make: (at: number, i: number, share: number) => Made,
): readonly Note[] {
  const count = Math.max(0, Math.ceil((to - from) / step - 1e-6));
  return Array.from({ length: count }, (_, i) =>
    listOf(make(from + i * step, i, i / count)),
  ).flat();
}

/** A note or some for each ring that lights. */
export const eachRing = (rings: readonly Ring[], make: (ring: Ring) => Made): readonly Note[] =>
  rings.flatMap((ring) => listOf(make(ring)));
