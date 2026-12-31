import type { Tuning } from '../config/tuning';
import type { Tally } from '../sim/tally';
import type { StrangeTally } from '../sim/strangeTally';
import type { CueSound } from './soundCues';

/** The groups in strangeSoundTuning.ts. */
type StrangeSound =
  | 'holdSound'
  | 'goOnSound'
  | 'coolingSound'
  | 'speedRamSound'
  | 'foldSound'
  | 'letFlySound'
  | 'blowSound'
  | 'openSound'
  | 'gulpSound'
  | 'giveBackSound'
  | 'swapSound';

/** A cue for one count of what the strange parts have done. */
const cue = (of: keyof StrangeTally, group: StrangeSound, wave: OscillatorType) => ({
  count: (t: Tally): number => t.strange[of],
  sound: (tuning: Tuning): CueSound => ({ look: tuning[group], wave }),
});

/** The sounds of the strange parts of Phase 12, for CUES in soundCues.ts. */
export const STRANGE_CUES = {
  hold: cue('holds', 'holdSound', 'sine'),
  goOn: cue('goesOn', 'goOnSound', 'sine'),
  cooling: cue('coolings', 'coolingSound', 'sine'),
  speedRam: cue('rams', 'speedRamSound', 'sawtooth'),
  fold: cue('folds', 'foldSound', 'triangle'),
  letFly: cue('orbitsLetGo', 'letFlySound', 'triangle'),
  blow: cue('blows', 'blowSound', 'sine'),
  open: cue('letsGo', 'openSound', 'sawtooth'),
  gulp: cue('gulps', 'gulpSound', 'sine'),
  giveBack: cue('givesBack', 'giveBackSound', 'triangle'),
  swap: cue('exchanges', 'swapSound', 'sine'),
} as const;
