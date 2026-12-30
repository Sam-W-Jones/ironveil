import * as z from 'zod';
import { suits } from '../sim/elites';
import { templatesFor } from '../sim/map';
import { ContentError, indexById } from './checks';
import {
  EncounterDefSchema,
  RoomTemplateSchema,
  SectorDefSchema,
  type EncounterDef,
  type EnemyDef,
  type FightKind,
  type RoomKind,
  type RoomTemplate,
  type SectorDef,
  type TraitDef,
} from './schemas';

/** The most kinds of enemy one fight may mix (plan, Phase 4). */
const MAX_KINDS = 3;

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
  const names = waves.flatMap((wave) => wave.enemies.map(({ enemyId }) => enemyId));
  for (const name of names) {
    if (!enemies.has(name)) {
      throw new ContentError(`encounters.json: ${id} uses unknown enemy "${name}"`);
    }
  }
  if (new Set(names).size > MAX_KINDS) {
    throw new ContentError(
      `encounters.json: ${id} mixes more than ${MAX_KINDS} kinds of enemy, too many to read at once`,
    );
  }
  // The boss's death is what drops parts and opens the lift.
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

/** Checks a fight's elites: each trait exists and changes something, and an elite room has one at least. */
function checkElites(
  { id, kinds, waves }: EncounterDef,
  enemies: ReadonlyMap<string, EnemyDef>,
  elites: ReadonlyMap<string, TraitDef>,
): void {
  let count = 0;
  for (const { enemyId, elite } of waves.flatMap((wave) => wave.enemies)) {
    if (elite === undefined) continue;
    count += 1;
    const enemy = enemies.get(enemyId);
    if (enemy?.rank === 'boss') {
      throw new ContentError(`encounters.json: ${id} makes an elite of "${enemyId}", a boss`);
    }
    if (elite === 'any') continue;
    const trait = elites.get(elite);
    if (!trait) throw new ContentError(`encounters.json: ${id} uses unknown trait "${elite}"`);
    if (enemy && !suits(trait, enemy)) {
      throw new ContentError(
        `encounters.json: ${id} makes "${enemyId}" ${elite}, which changes nothing about it`,
      );
    }
  }
  if (kinds.includes('elite') && count === 0) {
    throw new ContentError(`encounters.json: ${id} is an elite fight with no elite in it`);
  }
}

/** Every fight a sector lists, with the kind of room it lists it for. */
function fightsOf({ encounters, bossEncounterId }: SectorDef): { id: string; kind: FightKind }[] {
  return [
    ...encounters.fight.map((id) => ({ id, kind: 'fight' as const })),
    ...encounters.elite.map((id) => ({ id, kind: 'elite' as const })),
    { id: bossEncounterId, kind: 'boss' },
  ];
}

function checkSectorRooms(sector: SectorDef, rooms: ReadonlyMap<string, RoomTemplate>): void {
  for (const id of sector.rooms) {
    if (!rooms.has(id)) {
      throw new ContentError(`sectors.json: ${sector.id} uses unknown room "${id}"`);
    }
  }
  const kinds: RoomKind[] = ['start', 'fight', 'bay', 'boss'];
  if (sector.eliteChance > 0) kinds.push('elite');
  for (const kind of kinds) {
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
  if (sector.eliteChance > 0 && sector.encounters.elite.length === 0) {
    throw new ContentError(`sectors.json: ${sector.id} may have an elite room, but no elite fight`);
  }
}
