import type { meleeSounds } from '../config/meleeSounds';
import type { Tuning } from '../config/tuning';
import type { Tally } from '../sim/tally';
import type { GearSlot } from '../sim/slots';
import type { World } from '../sim/world';
import { STRANGE_CUES } from './strangeCues';
import { gearCues } from './gearCues';
import type { SoundLook } from './synth';

/** What a cue plays: a sound's numbers and its waveform. */
export interface CueSound {
  readonly look: SoundLook;
  readonly wave: OscillatorType;
  /** The least time between two of it, where that is not sound.minGapMs. */
  readonly gapMs?: number;
}

/** The sound groups in soundTuning.ts that cues play. */
type SoundGroup =
  | 'enemyShotSound'
  | 'drySound'
  | 'hitSound'
  | 'hurtSound'
  | 'grazeSound'
  | 'killSound'
  | 'pulseSound'
  | 'ventSound'
  | 'aegisSound'
  | 'aegisBreakSound'
  | 'echoSound'
  | 'stillSound'
  | 'burnSound'
  | 'markSound'
  | 'grindSound'
  | 'ramSound'
  | 'dashSound'
  | 'plateSound'
  | 'crateHitSound'
  | 'crateBreakSound'
  | 'warningSound'
  | 'chargeSound'
  | 'landingSound'
  | 'blastSound'
  | 'ringSound'
  | 'spraySound'
  | 'summonSound'
  | 'phaseSound'
  | 'partLostSound'
  | 'fitSound'
  | 'lockSound'
  | 'knockSound'
  | 'clearSound'
  | 'repairSound'
  | 'liftSound'
  | keyof typeof meleeSounds;

/** A sound tuned in soundTuning.ts, with its waveform: the one choice that is not a number. */
const tuned =
  (group: SoundGroup, wave: OscillatorType) =>
  (tuning: Tuning): CueSound => ({ look: tuning[group], wave });

/**
 * The shot of the weapon in an arm now, from its part in parts.json, so
 * each weapon sounds like itself and a new one needs no code. Silent for
 * an empty arm.
 */
const armShot =
  (slot: GearSlot) =>
  (_tuning: Tuning, world: World): CueSound | null => {
    const id = world.player.build[slot];
    const part = id === null ? undefined : world.content.parts.get(id);
    return part?.slot === 'arm' ? { look: part.sound, wave: part.sound.wave } : null;
  };

/** The same for the sound a slow arm makes as it comes ready again. */
const armReady =
  (slot: GearSlot) =>
  (_tuning: Tuning, world: World): CueSound | null => {
    const part = world.content.parts.get(world.player.build[slot] ?? '');
    const sound = part?.slot === 'arm' ? part.ready?.sound : undefined;
    return sound ? { look: sound, wave: sound.wave } : null;
  };

/**
 * The game's sounds, and what sets each one off. Each reads one count from
 * the world's tally (see src/sim/tally.ts), and finds its sound in the
 * tuning, or in the part that made it.
 */
export const CUES = {
  leftShot: { count: (t: Tally) => t.armShots.leftArm, sound: armShot('leftArm') },
  rightShot: { count: (t: Tally) => t.armShots.rightArm, sound: armShot('rightArm') },
  // For a core that takes an arm in either place.
  headShot: { count: (t: Tally) => t.armShots.head, sound: armShot('head') },
  backShot: { count: (t: Tally) => t.armShots.back, sound: armShot('back') },
  leftReady: { count: (t: Tally) => t.armsReady.leftArm, sound: armReady('leftArm') },
  rightReady: { count: (t: Tally) => t.armsReady.rightArm, sound: armReady('rightArm') },
  headReady: { count: (t: Tally) => t.armsReady.head, sound: armReady('head') },
  backReady: { count: (t: Tally) => t.armsReady.back, sound: armReady('back') },
  dry: { count: (t: Tally) => t.dryPresses, sound: tuned('drySound', 'square') },
  enemyShot: { count: (t: Tally) => t.enemyVolleys, sound: tuned('enemyShotSound', 'triangle') },
  hit: { count: (t: Tally) => t.enemyHits, sound: tuned('hitSound', 'sine') },
  hurt: { count: (t: Tally) => t.playerHits, sound: tuned('hurtSound', 'sawtooth') },
  graze: {
    count: (t: Tally) => t.grazes,
    sound: (tuning) => ({
      look: tuning.grazeSound,
      wave: 'triangle',
      gapMs: tuning.sound.grazeGapMs,
    }),
  },
  kill: { count: (t: Tally) => t.kills, sound: tuned('killSound', 'sine') },
  pulse: { count: (t: Tally) => t.pulses, sound: tuned('pulseSound', 'sine') },
  vent: { count: (t: Tally) => t.vents, sound: tuned('ventSound', 'sine') },
  aegis: { count: (t: Tally) => t.aegisRaised, sound: tuned('aegisSound', 'triangle') },
  aegisBreak: { count: (t: Tally) => t.aegisBroken, sound: tuned('aegisBreakSound', 'triangle') },
  echo: { count: (t: Tally) => t.echoes, sound: tuned('echoSound', 'triangle') },
  still: { count: (t: Tally) => t.stills, sound: tuned('stillSound', 'sine') },
  burn: { count: (t: Tally) => t.burns, sound: tuned('burnSound', 'sawtooth') },
  mark: { count: (t: Tally) => t.marks, sound: tuned('markSound', 'triangle') },
  grind: {
    count: (t: Tally) => t.ground,
    sound: (tuning) => ({ look: tuning.grindSound, wave: 'sawtooth', gapMs: 90 }),
  },
  ram: { count: (t: Tally) => t.rams, sound: tuned('ramSound', 'sine') },
  dash: { count: (t: Tally) => t.dashes, sound: tuned('dashSound', 'sine') },
  crateHit: {
    count: (t: Tally) => t.crateHits,
    sound: (tuning) => ({
      look: tuning.crateHitSound,
      wave: 'triangle',
      gapMs: tuning.sound.crateGapMs,
    }),
  },
  crateBreak: {
    count: (t: Tally) => t.crateBreaks,
    sound: (tuning) => ({
      look: tuning.crateBreakSound,
      wave: 'sawtooth',
      gapMs: tuning.sound.crateGapMs,
    }),
  },
  plate: { count: (t: Tally) => t.plateHits, sound: tuned('plateSound', 'square') },
  warning: { count: (t: Tally) => t.warnings, sound: tuned('warningSound', 'triangle') },
  charge: { count: (t: Tally) => t.charges, sound: tuned('chargeSound', 'sawtooth') },
  blast: { count: (t: Tally) => t.blasts, sound: tuned('blastSound', 'sawtooth') },
  ring: {
    count: (t: Tally) => t.rings,
    sound: (tuning) => ({ look: tuning.ringSound, wave: 'sine', gapMs: tuning.sound.grazeGapMs }),
  },
  spray: { count: (t: Tally) => t.sprays, sound: tuned('spraySound', 'triangle') },
  landing: { count: (t: Tally) => t.shellLandings, sound: tuned('landingSound', 'sine') },
  summon: { count: (t: Tally) => t.summons, sound: tuned('summonSound', 'triangle') },
  phase: { count: (t: Tally) => t.bossPhases, sound: tuned('phaseSound', 'sawtooth') },
  partLost: { count: (t: Tally) => t.partsLost, sound: tuned('partLostSound', 'square') },
  fit: { count: (t: Tally) => t.partsFitted, sound: tuned('fitSound', 'triangle') },
  lock: { count: (t: Tally) => t.doorSlams, sound: tuned('lockSound', 'sawtooth') },
  knock: { count: (t: Tally) => t.doorKnocks, sound: tuned('knockSound', 'triangle') },
  clear: { count: (t: Tally) => t.roomsCleared, sound: tuned('clearSound', 'triangle') },
  repair: { count: (t: Tally) => t.repairs, sound: tuned('repairSound', 'triangle') },
  lift: { count: (t: Tally) => t.liftRides, sound: tuned('liftSound', 'sine') },
  guard: { count: (t: Tally) => t.guardGained, sound: tuned('guardSound', 'triangle') },
  guardBreak: { count: (t: Tally) => t.guardBroken, sound: tuned('guardBreakSound', 'triangle') },
  pile: { count: (t: Tally) => t.pileHits, sound: tuned('pileSound', 'sine') },
  slam: { count: (t: Tally) => t.slams, sound: tuned('slamSound', 'sine') },
  maul: { count: (t: Tally) => t.maulLandings, sound: tuned('maulSound', 'sine') },
  ballBurst: { count: (t: Tally) => t.ballBursts, sound: tuned('burstSound', 'sine') },
  hookBite: { count: (t: Tally) => t.hookBites, sound: tuned('biteSound', 'square') },
  hookStrike: { count: (t: Tally) => t.hookStrikes, sound: tuned('strikeSound', 'triangle') },
  sling: { count: (t: Tally) => t.slings, sound: tuned('slingSound', 'sine') },
  rush: { count: (t: Tally) => t.rushes, sound: tuned('packRushSound', 'sawtooth') },
  rushBack: { count: (t: Tally) => t.rushesBack, sound: tuned('rushBackSound', 'triangle') },
  // Last, so that TypeScript refuses a cue of a name that is used above.
  ...gearCues,
  ...STRANGE_CUES,
} as const satisfies Record<
  string,
  {
    count: (t: Tally) => number;
    sound: (tuning: Tuning, world: World) => CueSound | null;
  }
>;

export type Cue = keyof typeof CUES;

export const CUE_NAMES = Object.keys(CUES) as Cue[];

/**
 * Turns the tally into the sounds due since the last frame. Each sound plays
 * once a frame at most, however many of its events the frame's steps held.
 */
export class CueReader {
  private last: Tally | null = null;
  private readonly counts = Object.fromEntries(CUE_NAMES.map((cue) => [cue, 0])) as Record<
    Cue,
    number
  >;
  private readonly due: Cue[] = [];

  /**
   * The sounds for what the tally counted since the last read. The first read
   * of each world gives none, so nothing that happened before the game could
   * play, or before a saved run was left, is heard late. The list is reused, so read it before the next call.
   */
  read(tally: Tally): readonly Cue[] {
    this.due.length = 0;
    for (const cue of CUE_NAMES) {
      const count = CUES[cue].count(tally);
      if (this.last === tally && count > this.counts[cue]) this.due.push(cue);
      this.counts[cue] = count;
    }
    this.last = tally;
    return this.due;
  }
}
