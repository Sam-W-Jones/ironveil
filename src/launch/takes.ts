import type { TakeId } from '../config/launchSoundTuning';
import type { Take } from './score';
import { cold } from './takes/cold';
import { drive } from './takes/drive';
import { machine } from './takes/machine';

export type { TakeId };

/** Every piece the launch may have. */
export const TAKES: Readonly<Record<TakeId, Take>> = { cold, drive, machine };

/** The piece an address asks for with ?score=, or null if it names none there is. */
export const takeNamed = (name: string | null): TakeId | null =>
  name !== null && Object.hasOwn(TAKES, name) ? (name as TakeId) : null;
