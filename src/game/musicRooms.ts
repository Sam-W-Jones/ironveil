import type { Layer, MusicDef } from '../data/musicSchemas';
import type { RoomKind } from '../data/schemas';
import { isLocked } from '../sim/doors';
import type { RoomPhase } from '../sim/runState';
import type { World } from '../sim/world';

/**
 * Which layers of the music the room calls for (plan, Phase 6): one when it
 * is quiet, two in a fight, all three for a boss, and none once the run has
 * ended, so only the drone is left. Pure, so tests can check it.
 */

/** Which layers should be up. */
export type Layers = Readonly<Record<Layer, boolean>>;

const QUIET: Layers = { bass: true, pulse: false, high: false };

/** What the room is doing, as far as the music cares. */
export interface RoomFacts {
  /** Null in the sandbox, which has no rooms. */
  readonly kind: RoomKind | null;
  readonly phase: RoomPhase | null;
  readonly ended: boolean;
  /** Whether its doors are locked: see doors.ts. */
  readonly locked: boolean;
  /** Enemies in the room: all the sandbox has to go by. */
  readonly foes: number;
}

export function layersFor({ kind, phase, ended, locked, foes }: RoomFacts): Layers {
  if (ended) return { bass: false, pulse: false, high: false };
  const boss = kind === 'boss';
  const fighting = phase === null ? foes > 0 : phase === 'fighting';
  // A boss's room is tense from the moment its doors lock on you, before its fight.
  const pulse = fighting || (boss && locked);
  return { bass: true, pulse, high: boss && fighting };
}

/** What the music should be doing now: which sector's score, and which layers. */
export interface Want {
  readonly music: MusicDef;
  readonly layers: Layers;
}

/** Reads the world for the music, or with `quiet` only which sector's it is. Null if the sector has no score, which the content check rules out. */
export function wantOf(
  world: World,
  music: ReadonlyMap<string, MusicDef>,
  quiet = false,
): Want | null {
  const { run } = world;
  const sector = world.content.sectors[run?.sector ?? 0];
  const def = sector && music.get(sector.id);
  if (!def) return null;
  if (quiet) return { music: def, layers: QUIET };
  const room = run?.map.rooms[run.roomId];
  const layers = layersFor({
    kind: room?.kind ?? null,
    phase: run?.phase ?? null,
    ended: run?.ended != null,
    locked: run ? isLocked(run) : false,
    foes: world.enemies.length,
  });
  return { music: def, layers };
}
