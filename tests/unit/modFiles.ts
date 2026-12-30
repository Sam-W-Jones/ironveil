import builds from '../../src/data/builds.json';
import elites from '../../src/data/elites.json';
import encounters from '../../src/data/encounters.json';
import enemies from '../../src/data/enemies.json';
import loot from '../../src/data/loot.json';
import mods from '../../src/data/mods.json';
import parts from '../../src/data/parts.json';
import patterns from '../../src/data/patterns.json';
import room from '../../src/data/room.json';
import rooms from '../../src/data/rooms.json';
import sectors from '../../src/data/sectors.json';
import threats from '../../src/data/threats.json';
import { upgradeFiles as upgrades } from '../../src/data/upgradeFiles';
import type { ContentFiles } from '../../src/data/content';

/** A modifier as the file has it, for a test to edit. */
export interface LooseMod {
  id: string;
  skip: { part: string; why: string }[];
  tiers?: string[];
  [key: string]: unknown;
}

/** An upgrade as the file has it. */
export interface LooseUpgrade {
  id: string;
  part: string;
  name: string;
  line: string;
  set?: Record<string, unknown>;
  pattern?: Record<string, unknown>;
}

/** The content files as data, fresh copies a test may break, with mods, upgrades and parts to hand. */
export class ModFiles {
  readonly mods = structuredClone(mods) as LooseMod[];
  readonly upgrades = structuredClone(upgrades) as LooseUpgrade[];
  readonly parts = structuredClone(parts) as Record<string, unknown>[];
  private readonly rest = structuredClone({
    patterns,
    enemies,
    elites,
    room,
    builds,
    rooms,
    encounters,
    sectors,
    loot,
    threats,
  });

  /** The files as parseContent reads them. */
  all(): ContentFiles {
    return { ...this.rest, parts: this.parts, mods: this.mods, upgrades: this.upgrades };
  }
}
