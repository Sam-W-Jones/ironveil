import type { Level, ShotLevels } from '../config/launchShotTuning';
import type { Tuning } from '../config/tuning';
import { TURNS } from './acting';
import { mix, smooth, span } from './curve';
import type { Cues, ShotName } from './timeline';

/** Whose levels a moment has: those of one part of the launch, on their way to those of another. */
export interface Between {
  readonly from: ShotLevels;
  readonly to: ShotLevels;
  readonly share: number;
}

const at = (from: ShotLevels, to: ShotLevels = from, share = 0): Between => ({ from, to, share });

/** They cut with the shots, but blend where one picture goes on: once the lens has found what it was thrown at, behind the muzzle's flash, as the pose is struck, and as it turns over. */
export function between(
  shot: ShotName,
  ms: number,
  { shots, muzzle, open, dive, beat }: Cues,
  { findAfter, findOver, darkOver, litAfter, litOver, darkBy }: Tuning['launchLight'],
): Between {
  const over = (from: number, to: number): number => smooth(span(ms, from, to));
  switch (shot) {
    case 'lower':
      return at('launchLower');
    case 'lockLeft':
    case 'lockRight':
    case 'eyes':
    case 'hand':
    case 'vent':
    case 'number': {
      const found = span(ms, shots[shot].from, shots[shot].to);
      return at(
        'launchLooks',
        'launchBreech',
        smooth(span(found, findAfter, findAfter + findOver)),
      );
    }
    case 'doors':
    case 'rails':
    case 'brace':
    case 'hold':
      return at('launchRails');
    case 'pass':
      return at('launchPass');
    case 'ride':
      return at('launchRide');
    case 'out':
      return at('launchMuzzle', 'launchBy', over(muzzle, muzzle + beat * darkOver));
    case 'pose':
    case 'dive':
      if (ms >= dive - beat * TURNS)
        return at('launchPose', 'launchDive', over(dive - beat * TURNS, dive + beat * darkBy));
      return at(
        'launchOpening',
        'launchPose',
        over(open + beat * litAfter, open + beat * (litAfter + litOver)),
      );
    default:
      return at('launchBreech');
  }
}

/** Which full strength each level is a share of. */
const SCALES = {
  sun: ['launchLight', 'sun'],
  fill: ['launchLight', 'fill'],
  earthshine: ['launchLight', 'earthshine'],
  lamp: ['launchLight', 'lamp'],
  work: ['launchLight', 'work'],
  ring: ['launchLight', 'ringOnMech'],
  rim: ['launchLight', 'rim'],
  shine: ['launchLight', 'shine'],
  windows: ['launchLight', 'windows'],
  flames: ['launchFlame', 'jets'],
  glow: ['launchFlame', 'light'],
  wings: ['launchFlame', 'wings'],
  plume: ['launchFlame', 'plume'],
  sparks: ['launchWorld', 'sparks'],
  vapour: ['launchWorld', 'vapour'],
  streaks: ['launchWorld', 'streaks'],
  shutter: ['launchCamera', 'shutterMs'],
} as const satisfies Record<Level, readonly [keyof Tuning, string]>;
const LEVELS = Object.entries(SCALES) as [Level, (typeof SCALES)[Level]][];

/** The level of one thing at a moment, from 0 for none: 1 is its full strength. */
export function levelAt(tuning: Tuning, { from, to, share }: Between, level: Level): number {
  const of = (part: ShotLevels): number =>
    (tuning[part] as Partial<Record<Level, number>>)[level] ?? 1;
  return mix(of(from), of(to), share);
}

/** The tuning as the light and the air have it at a moment: every full strength times its shot's level. */
export function levelled(tuning: Tuning, shot: ShotName, ms: number, cues: Cues): Tuning {
  const out = {
    ...tuning,
    launchCamera: { ...tuning.launchCamera },
    launchLight: { ...tuning.launchLight },
    launchFlame: { ...tuning.launchFlame },
    launchWorld: { ...tuning.launchWorld },
  };
  const now = between(shot, ms, cues, tuning.launchLight);
  for (const [level, [group, key]] of LEVELS)
    (out[group] as Record<string, number | string>)[key] =
      (out[group] as Record<string, number>)[key] * levelAt(tuning, now, level);
  return out;
}
