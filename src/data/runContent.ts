import * as z from 'zod';
import { suits } from '../sim/elites';
import { MAX_KINDS } from '../sim/limits';
import { templatesFor } from '../sim/map';
import { ContentError, indexById } from './checks';
import {
  EncounterDefSchema,
  RoomTemplateSchema,
  SectorDefSchema,
  type EncounterDef,
  type EnemyDef,
  type FightKind,
  type RoomTemplate,
  type SectorDef,
  type TraitDef,
  type WaveDef,
  kindsOf,
} from './schemas';

/** What a run is made of: its room templates, fights and sectors. */
export interface RunContent {
  readonly rooms: ReadonlyMap<string, RoomTemplate>;
  readonly encounters: ReadonlyMap<string, EncounterDef>;
  /** In the order a run goes down through them. */
  readonly sectors: readonly SectorDef[];
}

/** The run's files as read from disk, before any checks. */
export interface RunFiles {
  readonly rooms: unknown;
  readonly encounters: unknown;
  readonly sectors: unknown;
}

/** Checks the run's files, and that every id they use exists and suits its place. */
export function parseRunContent(
  files: RunFiles,
  enemies: ReadonlyMap<string, EnemyDef>,
  elites: ReadonlyMap<string, TraitDef>,
): RunContent {
  const rooms = indexById('rooms.json', z.array(RoomTemplateSchema), files.rooms);
  const encounters = indexById('encounters.json', z.array(EncounterDefSchema), files.encounters);
  const sectors = indexById('sectors.json', z.array(SectorDefSchema).min(1), files.sectors);
  for (const encounter of encounters.values()) {
    checkElites(encounter, enemies, elites);
    checkEncounter(encounter, enemies, sectors);
  }
  for (const sector of sectors.values()) {
    checkSectorRooms(sector, rooms);
    checkSectorFights(sector, encounters);
  }
  return { rooms, encounters, sectors: [...sectors.values()] };
}

function checkEncounter(
  { id, kinds, sectors: suits, waves }: EncounterDef,
  enemies: ReadonlyMap<string, EnemyDef>,
  sectors: ReadonlyMap<string, SectorDef>,
): void {
  for (const [w, wave] of waves.entries()) {
    for (const [n, entry] of wave.enemies.entries()) {
      const where = `${id}, wave ${w + 1}, entry ${n + 1}`;
      for (const name of kindsOf(entry)) {
        if (!enemies.has(name)) {
          throw new ContentError(`encounters.json: ${where} uses unknown enemy "${name}"`);
        }
      }
      if (entry.or?.some((name) => enemies.get(name)?.rank === 'boss')) {
        throw new ContentError(`encounters.json: ${where} may be a boss, which "or" never allows`);
      }
    }
    // What stands in the room at once: the wave, and what may still be left of the one before.
    const before = w > 0 && mayOverlap(waves[w - 1]) ? waves[w - 1].enemies : [];
    if (mostKinds([...before, ...wave.enemies]) > MAX_KINDS) {
      throw new ContentError(
        `encounters.json: ${id}, wave ${w + 1} may mix more than ${MAX_KINDS} kinds of enemy, too many to read at once`,
      );
    }
  }
  // The boss's death is what drops parts and opens the lift.
  const names = waves.flatMap((wave) => wave.enemies.map(({ enemyId }) => enemyId));
  if (kinds.includes('boss') && !names.some((name) => enemies.get(name)?.rank === 'boss')) {
    throw new ContentError(`encounters.json: ${id} is a boss fight with no enemy of rank "boss"`);
  }
  // Said in both files, so a fight can be moved without leaving half of it
  // behind: one no sector lists would never be met, and nothing would show it.
  for (const name of suits) {
    const sector = sectors.get(name);
    if (!sector) throw new ContentError(`encounters.json: ${id} suits unknown sector "${name}"`);
    if (!fightsOf(sector).some((fight) => fight.id === id)) {
      throw new ContentError(
        `encounters.json: ${id} suits sector "${name}", which does not list it`,
      );
    }
  }
}

/** Whether some of a wave may still be there when the next one comes. */
const mayOverlap = ({ nextWhenLeft = 0, nextAfterMs }: WaveDef): boolean =>
  nextWhenLeft > 0 || nextAfterMs !== undefined;

/** The most kinds of enemy these entries can bring together, by any draw. */
function mostKinds(entries: readonly WaveDef['enemies'][number][]): number {
  let best = 0;
  const walk = (i: number, chosen: readonly string[]): void => {
    if (i === entries.length) {
      best = Math.max(best, new Set(chosen).size);
      return;
    }
    for (const name of kindsOf(entries[i])) walk(i + 1, [...chosen, name]);
  };
  walk(0, []);
  return best;
}

/** Checks a fight's elites: each trait exists and changes something, and an elite room has one at least. */
function checkElites(
  { id, kinds, waves }: EncounterDef,
  enemies: ReadonlyMap<string, EnemyDef>,
  elites: ReadonlyMap<string, TraitDef>,
): void {
  let count = 0;
  for (const entry of waves.flatMap((wave) => wave.enemies)) {
    const { elite } = entry;
    if (elite === undefined) continue;
    count += 1;
    // Whichever kind it turns out to be must take the trait.
    for (const name of kindsOf(entry)) {
      const enemy = enemies.get(name);
      if (enemy?.rank === 'boss') {
        throw new ContentError(`encounters.json: ${id} makes an elite of "${name}", a boss`);
      }
      if (elite === 'any') continue;
      const trait = elites.get(elite);
      if (!trait) throw new ContentError(`encounters.json: ${id} uses unknown trait "${elite}"`);
      if (enemy && !suits(trait, enemy)) {
        throw new ContentError(
          `encounters.json: ${id} makes "${name}" ${elite}, which changes nothing about it`,
        );
      }
    }
  }
  if (kinds.includes('elite') && count === 0) {
    throw new ContentError(`encounters.json: ${id} is an elite fight with no elite in it`);
  }
}

/** Every fight a sector lists, with the kind of room it lists it for. */
function fightsOf({ encounters, bosses }: SectorDef): { id: string; kind: FightKind }[] {
  return [
    ...encounters.fight.map((id) => ({ id, kind: 'fight' as const })),
    ...encounters.elite.map((id) => ({ id, kind: 'elite' as const })),
    ...bosses.map(({ encounterId: id }) => ({ id, kind: 'boss' as const })),
  ];
}

function checkSectorRooms(sector: SectorDef, rooms: ReadonlyMap<string, RoomTemplate>): void {
  for (const id of sector.rooms) {
    if (!rooms.has(id)) {
      throw new ContentError(`sectors.json: ${sector.id} uses unknown room "${id}"`);
    }
  }
  for (const { encounterId, roomId } of sector.bosses) {
    if (!rooms.get(roomId)?.kinds.includes('boss')) {
      throw new ContentError(
        `sectors.json: ${sector.id} fights "${encounterId}" in "${roomId}", which is no boss room`,
      );
    }
  }
  for (const kind of ['start', 'fight', 'bay', 'elite'] as const) {
    // Two rooms with a door between them never share a template.
    const needed = kind === 'fight' ? 2 : 1;
    if (new Set(templatesFor(sector, kind, rooms)).size < needed) {
      throw new ContentError(
        `sectors.json: ${sector.id} needs at least ${needed} of its rooms to suit kind "${kind}"`,
      );
    }
  }
}

function checkSectorFights(sector: SectorDef, encounters: ReadonlyMap<string, EncounterDef>): void {
  for (const { id, kind } of fightsOf(sector)) {
    const encounter = encounters.get(id);
    if (!encounter) {
      throw new ContentError(`sectors.json: ${sector.id} uses unknown encounter "${id}"`);
    }
    if (!encounter.kinds.includes(kind)) {
      throw new ContentError(
        `sectors.json: ${sector.id} uses "${id}" for kind "${kind}", which it does not suit`,
      );
    }
    if (!encounter.sectors.includes(sector.id)) {
      throw new ContentError(
        `sectors.json: ${sector.id} lists "${id}", which does not say it suits it`,
      );
    }
  }
  // A map hands out its fights by grade, so one with none of a grade has nothing for those rooms.
  for (const grade of [1, 2, 3] as const) {
    if (!sector.encounters.fight.some((id) => encounters.get(id)?.grade === grade)) {
      throw new ContentError(`sectors.json: ${sector.id} has no fight of grade ${grade}`);
    }
  }
  if (sector.encounters.elite.length === 0) {
    throw new ContentError(`sectors.json: ${sector.id} has an elite room, but no elite fight`);
  }
}
