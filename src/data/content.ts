import * as z from 'zod';
import { budgetOf, powerLeft } from '../sim/budget';
import { DEFAULT_BUILD_ID, fittedParts, SLOT_NAMES, slotKinds } from '../sim/build';
import buildsFile from './builds.json';
import { check, ContentError, indexById } from './checks';
import { readCouplings } from './couplings';
import couplingsFile from './couplings.json';
import elitesFile from './elites.json';
import encountersFile from './encounters.json';
import { checkEnemies, checkTraits } from './enemyChecks';
import enemiesFile from './enemies.json';
import { parseLoot } from './lootContent';
import lootFile from './loot.json';
import { makeMods } from './mods';
import modsFile from './mods.json';
import partsFile from './parts.json';
import { checkBursts, checkGear, checkGun } from './patternChecks';
import { checkQuirks } from './quirkChecks';
import patternsFile from './patterns.json';
import roomFile from './room.json';
import roomsFile from './rooms.json';
import { parseRunContent, type RunContent, type RunFiles } from './runContent';
import {
  BuildDefSchema,
  EnemyDefSchema,
  PartDefSchema,
  PatternDefSchema,
  RoomDefSchema,
  ThreatDefSchema,
  TraitDefSchema,
  type BuildDef,
  type CouplingDef,
  type EnemyDef,
  type LootDef,
  type ModDef,
  type PartDef,
  type PatternDef,
  type RoomDef,
  type ThreatDef,
  type TraitDef,
  type UpgradeDef,
} from './schemas';
import sectorsFile from './sectors.json';
import threatsFile from './threats.json';
import { byPart, readUpgrades, withUpgraded } from './upgrades';
import { upgradeFiles } from './upgradeFiles';

export { ContentError } from './checks';

/** Everything the simulation reads from src/data, checked and indexed by id. */
export interface Content extends RunContent {
  readonly patterns: ReadonlyMap<string, PatternDef>;
  readonly enemies: ReadonlyMap<string, EnemyDef>;
  /** The traits that make an enemy an elite. */
  readonly elites: ReadonlyMap<string, TraitDef>;
  /** The sandbox's room. A run's rooms are in `rooms`. */
  readonly room: RoomDef;
  /**
   * Every part: those in parts.json, then the modified ones made from them. It
   * also has every upgraded part, by its id, but lists none: see upgrades.ts.
   */
  readonly parts: ReadonlyMap<string, PartDef>;
  /** The modifiers in mods.json, by id. */
  readonly mods: ReadonlyMap<string, ModDef>;
  /** The parts made from each plain part, by the plain part's id: a part with no modifier has none. */
  readonly variants: ReadonlyMap<string, readonly PartDef[]>;
  /** The upgrades in src/data/upgrades, by id. */
  readonly upgrades: ReadonlyMap<string, UpgradeDef>;
  /** The upgrades each plain part has a choice of, by the plain part's id: one without any is not there. */
  readonly upgradesOf: ReadonlyMap<string, readonly UpgradeDef[]>;
  /** The pairs of parts that do something together, by id: see src/sim/couplings.ts. */
  readonly couplings: ReadonlyMap<string, CouplingDef>;
  readonly builds: ReadonlyMap<string, BuildDef>;
  /** What each sector pays in parts, by the sector's id. */
  readonly loot: ReadonlyMap<string, LootDef>;
  /** The levels a run can be played at above 0, the first being level 1. */
  readonly threats: readonly ThreatDef[];
}

/** Content files as read from disk, before any checks. */
export interface ContentFiles extends RunFiles {
  readonly patterns: unknown;
  readonly enemies: unknown;
  readonly elites: unknown;
  readonly room: unknown;
  readonly parts: unknown;
  readonly mods: unknown;
  readonly upgrades: unknown;
  /** None in a file set that has no use for them. */
  readonly couplings?: unknown;
  readonly builds: unknown;
  readonly loot: unknown;
  readonly threats: unknown;
}

/** Checks the pattern of every arm. */
function checkArms(parts: ReadonlyMap<string, PartDef>, patterns: ReadonlyMap<string, PatternDef>) {
  for (const part of parts.values()) {
    if (part.slot === 'arm') checkGun('parts.json', part, patterns);
  }
}

/** Checks every content file and the ids they use to refer to each other. */
export function parseContent(files: ContentFiles): Content {
  const plainPatterns = indexById('patterns.json', z.array(PatternDefSchema), files.patterns);
  const enemies = indexById('enemies.json', z.array(EnemyDefSchema), files.enemies);
  const elites = indexById('elites.json', z.array(TraitDefSchema), files.elites);
  const room = check('room.json', RoomDefSchema, files.room);
  const plainParts = indexById('parts.json', z.array(PartDefSchema), files.parts);
  for (const { id, mod, upgrade, base } of plainParts.values()) {
    if ((mod ?? upgrade ?? base) === undefined) continue;
    throw new ContentError(
      `parts.json: ${id} names a modifier or an upgrade: neither is given here`,
    );
  }
  checkArms(plainParts, plainPatterns);
  const made = makeMods(files.mods, plainParts, plainPatterns);
  // The made ones follow the plain ones, so that every list of parts keeps its order.
  const upgrades = readUpgrades(files.upgrades, plainParts);
  const { parts, patterns } = withUpgraded({
    defs: upgrades,
    mods: made.defs,
    parts: new Map([
      ...plainParts,
      ...[...made.parts.values()].flat().map((p) => [p.id, p] as const),
    ]),
    patterns: new Map([...plainPatterns, ...made.patterns.map((p) => [p.id, p] as const)]),
  });
  const couplings = readCouplings(files.couplings ?? [], {
    parts: plainParts,
    patterns: plainPatterns,
  });
  const builds = indexById('builds.json', z.array(BuildDefSchema), files.builds);

  checkBursts(patterns);
  checkEnemies({ patterns, enemies, builds });
  checkTraits(elites, patterns);
  checkArms(parts, patterns);
  checkQuirks(parts, patterns);
  checkGear(parts, couplings, patterns);
  for (const build of builds.values()) {
    const kinds = slotKinds(build.slots, parts);
    for (const slot of SLOT_NAMES) {
      const id = build.slots[slot];
      if (id === null) continue;
      const kind = kinds[slot];
      if (parts.get(id)?.slot !== kind) {
        throw new ContentError(
          `builds.json: ${build.id}.${slot} takes a part of kind "${kind}", not "${id}"`,
        );
      }
    }
    // Power is a hard limit, so no build may start over it.
    const budget = budgetOf(fittedParts(build.slots, parts));
    if (powerLeft(budget) < 0) {
      throw new ContentError(
        `builds.json: ${build.id} draws ${budget.powerDraw} power, but its core supplies ${budget.powerSupply}`,
      );
    }
  }
  if (builds.get(DEFAULT_BUILD_ID)?.start?.opensAfter !== null) {
    throw new ContentError(
      `builds.json: the game starts with a "${DEFAULT_BUILD_ID}" build, which must always be open`,
    );
  }
  const run = parseRunContent(files, enemies, elites);
  const loot = parseLoot(files.loot, run.sectors, parts);
  const threats = check('threats.json', z.array(ThreatDefSchema), files.threats);
  for (const { id, start } of builds.values()) {
    const after = start?.opensAfter ?? null;
    if (after !== null && !run.sectors.some((sector) => sector.id === after)) {
      throw new ContentError(`builds.json: ${id} opens after "${after}", which is no sector`);
    }
  }
  return {
    ...{ patterns, enemies, elites, room, parts, builds, ...run, loot, threats },
    ...{ mods: made.defs, variants: made.parts, upgrades, upgradesOf: byPart(upgrades) },
    couplings,
  };
}

/** The content shipped with the game. Throws if any file is invalid. */
export function loadBuiltInContent(): Content {
  return parseContent({
    patterns: patternsFile,
    enemies: enemiesFile,
    elites: elitesFile,
    room: roomFile,
    parts: partsFile,
    mods: modsFile,
    upgrades: upgradeFiles,
    couplings: couplingsFile,
    builds: buildsFile,
    rooms: roomsFile,
    encounters: encountersFile,
    sectors: sectorsFile,
    loot: lootFile,
    threats: threatsFile,
  });
}
