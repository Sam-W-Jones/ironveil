import type { Gun, GunSettings } from './weapon';

/** An arm that fires another pattern every so many shots (Phase 12: its `every`), such as a shell among rounds. */
export interface EveryNth {
  /** One shot in this many is the other. */
  readonly shots: number;
  readonly patternId: string;
}

/** Counts a shot, and says which pattern it fires. */
export function patternOf(gun: Gun, { patternId, every }: GunSettings): string | undefined {
  if (!every) {
    gun.shots = 0;
    return patternId;
  }
  gun.shots += 1;
  if (gun.shots < every.shots) return patternId;
  gun.shots = 0;
  return every.patternId;
}
