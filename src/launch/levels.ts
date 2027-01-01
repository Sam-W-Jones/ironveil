import type { Level, ShotLevels } from '../config/launchShotTuning';
import type { Tuning } from '../config/tuning';
import { mix, smooth, span } from './curve';
import type { Cues, ShotName } from './timeline';

/** Whose levels a moment has: those of one part of the launch, on their way to those of another. */
export interface Between {
  readonly from: ShotLevels;
  readonly to: ShotLevels;
  readonly share: number;
}

const at = (from: ShotLevels, to: ShotLevels = from, share = 0): Between => ({ from, to, share });

/** They cut with the shots, but blend where one picture goes on: once the lens has found what it was cut to, behind the muzzle's flash, and all the way down the fall. */
export function between(
  shot: ShotName,
  ms: number,
  { shots, eyes, muzzle, by, burn, brake, beat }: Cues,
  { findAfter, findOver, darkOver }: Tuning['launchLight'],
): Between {
  const over = (from: number, to: number): number => smooth(span(ms, from, to));
  const found = over(
    shots[shot].from + beat * findAfter,
    shots[shot].from + beat * (findAfter + findOver),
  );
  switch (shot) {
    case 'lower':
      return at('launchLower');
    case 'stand':
      return at('launchLower', 'launchBreech', over(shots.stand.from, shots.stand.from + beat));
    case 'clamps':
      return at('launchLooks', 'launchClamps', found);
    // Slower for the arm: the light is all there only for the face.
    case 'eyes':
      return at(
        'launchLooks',
        'launchEyes',
        over(shots.eyes.from, mix(shots.eyes.from, eyes, 0.7)),
      );
    case 'doors':
      return at('launchLooks', 'launchRails', found);
    case 'pass':
      return at('launchPass');
    case 'ride':
      return at('launchRide');
    case 'out':
      return ms < by + beat * 0.4
        ? at('launchMuzzle', 'launchBy', over(muzzle, muzzle + beat * darkOver))
        : at('launchBy', 'launchOver', over(by + beat * 0.4, shots.over.from + beat * 0.5));
    case 'over':
      return at('launchBy', 'launchOver', over(by + beat * 0.4, shots.over.from + beat * 0.5));
    case 'air':
      return at('launchOver', 'launchAir', over(shots.air.from, burn + beat));
    case 'under':
      return at('launchUnder', 'launchBrake', over(brake, brake + beat * 0.2));
    default:
      return at('launchRails');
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
