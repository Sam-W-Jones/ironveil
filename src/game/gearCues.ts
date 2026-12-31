import type { Tuning } from '../config/tuning';
import type { gearSoundSpec } from '../config/gearSoundTuning';
import type { FlareKind } from '../sim/gear';
import type { Tally } from '../sim/tally';
import type { CueSound } from './soundCues';

type Group = keyof typeof gearSoundSpec;

const cue = (kind: FlareKind, group: Group, wave: OscillatorType) => ({
  count: ({ moments }: Tally): number => moments[kind] ?? 0,
  sound: (tuning: Tuning): CueSound => ({ look: tuning[group], wave }),
});

/** The sounds of the moments of your heads and back parts, for soundCues.ts to take in. */
export const gearCues = {
  launch: cue('launch', 'launchSound', 'sawtooth'),
  loaded: cue('loaded', 'loadedSound', 'triangle'),
  bank: cue('beam', 'bankSound', 'sawtooth'),
  freeze: cue('freeze', 'freezeSound', 'triangle'),
  jam: cue('jam', 'jamSound', 'square'),
  cold: cue('cold', 'coldSound', 'sine'),
  pickup: cue('pickup', 'pickupSound', 'triangle'),
  assay: cue('assay', 'assaySound', 'triangle'),
  blades: cue('blades', 'bladesSound', 'triangle'),
  drag: cue('drag', 'dragSound', 'sine'),
  riposte: cue('riposte', 'riposteSound', 'triangle'),
  reprisal: cue('reprisal', 'reprisalSound', 'triangle'),
  bloom: cue('bloom', 'bloomSound', 'sawtooth'),
  whiteHeat: cue('whiteHeat', 'whiteHeatSound', 'sawtooth'),
  relay: cue('relay', 'relaySound', 'sine'),
  follow: cue('follow', 'followSound', 'sine'),
  wipe: cue('clear', 'wipeSound', 'sine'),
  // As thick and fast as near misses, and as far apart.
  eat: {
    count: ({ moments }: Tally): number => moments.eat ?? 0,
    sound: (tuning: Tuning): CueSound => ({
      look: tuning.eatSound,
      wave: 'triangle',
      gapMs: tuning.sound.grazeGapMs,
    }),
  },
  sent: cue('sent', 'sentSound', 'triangle'),
  built: cue('built', 'builtSound', 'triangle'),
  both: cue('both', 'bothSound', 'square'),
  throw: cue('throw', 'throwSound', 'triangle'),
  catch: cue('catch', 'catchSound', 'triangle'),
  edge: cue('edge', 'edgeSound', 'triangle'),
  hotStart: cue('hotStart', 'hotStartSound', 'sawtooth'),
  rise: cue('lift', 'riseSound', 'sine'),
  settle: cue('settle', 'settleSound', 'sine'),
  shatter: cue('shatter', 'shatterSound', 'triangle'),
  heave: cue('heave', 'heaveSound', 'sawtooth'),
  breach: cue('breach', 'breachSound', 'square'),
  gather: cue('gather', 'gatherSound', 'sine'),
  collapse: cue('collapse', 'collapseSound', 'sawtooth'),
  blunderbuss: cue('blunderbuss', 'blunderbussSound', 'sawtooth'),
  relieve: cue('relieve', 'relieveSound', 'triangle'),
  covered: cue('covered', 'coveredSound', 'triangle'),
};
