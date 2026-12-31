import { tierLabel, tierLine } from '../bay/bayInfo';
import { partRows } from '../bay/bayStats';
import type { Content } from '../data/content';
import { isPlain } from '../data/mods';
import type { Family } from '../data/families';
import {
  everyAttack,
  kindsOf,
  type CouplingSide,
  type EnemyDef,
  type PartDef,
  type SectorDef,
} from '../data/schemas';
import type { Counts } from '../save/runKeeper';
import { isSide } from '../sim/couplings';
import { madeOf } from '../sim/madeParts';
import { enemyRows, type CodexRow } from './enemyStats';
import { lateEliteNote, traitNotes, type TraitNote } from './traits';

/**
 * Everything the codex says (plan, Phase 5), worked out from the content and
 * the record as plain data. Nothing here draws. It names no part and no enemy
 * of its own, so new content shows up by itself, and a thing you have not met
 * gives away nothing but its place in the list.
 */

/** The two lists, by the names the record keeps their counts under. */
export type CodexKind = keyof Counts;
export const CODEX_KINDS: readonly CodexKind[] = ['parts', 'enemies'];

/** What stands for every word of something you have not met. */
export const UNKNOWN = '—';

export interface CodexEntry {
  readonly id: string;
  /** Whether you have fitted it, or destroyed one. */
  readonly known: boolean;
  /** Its name, or UNKNOWN. */
  readonly name: string;
}

export interface CodexGroup {
  readonly label: string;
  readonly entries: readonly CodexEntry[];
}

export interface CodexList {
  readonly kind: CodexKind;
  readonly label: string;
  readonly groups: readonly CodexGroup[];
  /** How many of them you know, of how many. */
  readonly known: number;
  readonly total: number;
}

/** One thing's page. */
export interface CodexPage extends CodexEntry {
  readonly kind: CodexKind;
  /** The group it is in. */
  readonly group: string;
  /** Where it is in the whole list, such as "03 / 28". */
  readonly position: string;
  /** A part's tier, or an enemy's rank. */
  readonly tier: string;
  readonly description: string;
  /** What a report on it says, or '' for none. */
  readonly note: string;
  readonly rows: readonly CodexRow[];
  /** What its tier means, for a part. */
  readonly tierLine: string;
  /** The elite traits that suit an enemy, and the signs they show. */
  readonly traits: readonly TraitNote[];
  /** Where an elite has two of them, or '' for none. */
  readonly traitsNote: string;
  /** The upgrades a part has a choice of, each with what it does. */
  readonly upgrades: readonly TraitNote[];
  /** The modifiers you have met a part with, each with what it does. */
  readonly mods: readonly TraitNote[];
  /** The couplings you have found that a part is one of, and what each does. */
  readonly couplings: readonly TraitNote[];
  /** How often you have met it, in words. */
  readonly count: string;
}

const LIST_LABEL: Readonly<Record<CodexKind, string>> = { parts: 'Parts', enemies: 'Enemies' };

/** The heading for each kind of part, in the order of the mech's slots. */
const SLOT_GROUPS: Readonly<Record<PartDef['slot'], string>> = {
  core: 'Cores',
  legs: 'Legs',
  arm: 'Arms',
  head: 'Heads',
  back: 'Back parts',
};

/** What an arm of each kind is called. */
const FAMILY_LABEL: Readonly<Record<Family, string>> = {
  gun: 'gun',
  beam: 'beam arm',
  missile: 'missile arm',
  shell: 'mortar',
  melee: 'melee arm',
  drone: 'drone',
  shield: 'shield',
};

const RANK_LABEL: Readonly<Record<EnemyDef['rank'], string>> = { common: 'Common', boss: 'Boss' };

/** A heading, and the ids under it. */
interface Shelf {
  readonly label: string;
  readonly ids: readonly string[];
}

/** A part with a modifier has no page of its own: it is on the page of the plain part. */
function partShelves({ parts }: Content): Shelf[] {
  return Object.entries(SLOT_GROUPS).map(([slot, label]) => ({
    label,
    ids: [...parts.values()]
      .filter((part) => isPlain(part) && part.slot === slot)
      .map(({ id }) => id),
  }));
}

/**
 * How often you have met each part, with each part that has a modifier
 * counted toward the plain part it was made from. A record has parts by id,
 * so an older one holds only plain parts and reads the same.
 */
function metParts(counts: Counts, { parts }: Content): Counts {
  const folded: Record<string, number> = {};
  for (const [id, times] of Object.entries(counts.parts)) {
    const at = parts.get(id)?.base ?? id;
    folded[at] = (folded[at] ?? 0) + times;
  }
  return { ...counts, parts: folded };
}

/** The modifiers a plain part has been fitted with, in the order of mods.json. */
function modsMet(id: string, content: Content, counts: Counts): TraitNote[] {
  const met = Object.keys(counts.parts)
    .filter((key) => counts.parts[key]! > 0)
    .map(madeOf);
  return (content.variants.get(id) ?? [])
    .filter(({ mod }) => met.some((of) => of.plain === id && of.mod === mod))
    .flatMap(({ mod }) => content.mods.get(mod ?? '') ?? [])
    .map(noteOf);
}

/** The couplings you have found that this part is one of, each with the other part it needs. */
function couplingsFound(
  part: PartDef,
  { couplings, parts, patterns }: Content,
  found: Readonly<Record<string, number>>,
): TraitNote[] {
  const nameOf = ({ part: id, family }: CouplingSide): string => {
    if (id !== undefined) return `the ${parts.get(id)?.name ?? id}`;
    return family ? `any ${FAMILY_LABEL[family]}` : 'anything that bursts';
  };
  return [...couplings.values()]
    .filter(
      ({ id, parts: sides }) => found[id] && sides.some((side) => isSide(side, part, patterns)),
    )
    .map(({ name, line, parts: [one, two] }) => {
      const other = isSide(one, part, patterns) ? two : one;
      return { label: name, text: `With ${nameOf(other)}. ${line}` };
    });
}

const noteOf = ({ name, line }: { name: string; line: string }): TraitNote => ({
  label: name,
  text: line,
});

/** Every enemy a sector's fights bring in, and those they call in themselves. */
function enemiesOf({ encounters, bosses }: SectorDef, content: Content): Set<string> {
  const fights = [
    ...encounters.fight,
    ...encounters.elite,
    ...bosses.map(({ encounterId }) => encounterId),
  ];
  const found = new Set<string>();
  for (const { waves } of fights.flatMap((id) => content.encounters.get(id) ?? [])) {
    // Every kind a wave may bring, so the codex shows what a run could meet.
    for (const entry of waves.flatMap(({ enemies }) => enemies)) {
      for (const name of kindsOf(entry)) found.add(name);
    }
  }
  // A set takes in what is added while it is walked through.
  for (const id of found) {
    const enemy = content.enemies.get(id);
    for (const attack of enemy ? everyAttack(enemy) : []) {
      if (attack.kind === 'summon') found.add(attack.enemyId);
    }
  }
  return found;
}

/** The enemies under the first sector each is met in, and any that is in no sector last. */
function enemyShelves(content: Content): Shelf[] {
  const left = new Set(content.enemies.keys());
  const shelves = content.sectors.map((sector): Shelf => {
    const met = enemiesOf(sector, content);
    const ids = [...left].filter((id) => met.has(id));
    for (const id of ids) left.delete(id);
    return { label: sector.name, ids };
  });
  return [...shelves, { label: 'Elsewhere', ids: [...left] }];
}

const shelvesOf = (kind: CodexKind, content: Content): Shelf[] =>
  (kind === 'parts' ? partShelves(content) : enemyShelves(content)).filter(
    ({ ids }) => ids.length > 0,
  );

function entryOf(kind: CodexKind, id: string, content: Content, counts: Counts): CodexEntry {
  const known = (counts[kind][id] ?? 0) > 0;
  return { id, known, name: known ? (content[kind].get(id)?.name ?? id) : UNKNOWN };
}

/** One of the two lists, with everything in its place, met or not. */
export function codexList(kind: CodexKind, content: Content, record: Counts): CodexList {
  const counts = metParts(record, content);
  const groups = shelvesOf(kind, content).map(({ label, ids }) => ({
    label,
    entries: ids.map((id) => entryOf(kind, id, content, counts)),
  }));
  const all = groups.flatMap(({ entries }) => entries);
  const known = all.filter((entry) => entry.known).length;
  return { kind, label: LIST_LABEL[kind], groups, known, total: all.length };
}

/** Everything in a list, in its order. */
export const entriesOf = ({ groups }: CodexList): CodexEntry[] =>
  groups.flatMap(({ entries }) => entries);

/** The entry `by` places on from the one with this id, stopping at the ends. The first when there is no such id. */
export function entryAfter(list: CodexList, id: string | null, by: number): CodexEntry {
  const all = entriesOf(list);
  const at = all.findIndex((entry) => entry.id === id);
  return all[at < 0 ? 0 : Math.min(all.length - 1, Math.max(0, at + by))];
}

/** The page for one part or enemy. What you have not met has a page too, with nothing on it. */
export function codexPage(
  list: CodexList,
  id: string,
  content: Content,
  record: Counts,
  /** The couplings you have found, by id. */
  found: Readonly<Record<string, number>> = {},
): CodexPage {
  const counts = metParts(record, content);
  const { kind, groups, total } = list;
  const at = entriesOf(list).findIndex((entry) => entry.id === id);
  const two = (n: number): string => String(n).padStart(2, '0');
  const place = {
    kind,
    ...entryOf(kind, id, content, counts),
    group: groups.find(({ entries }) => entries.some((entry) => entry.id === id))?.label ?? '',
    position: `${two(at + 1)} / ${two(total)}`,
    count: timesText(kind, counts[kind][id] ?? 0),
  };
  const bare = {
    ...{ note: '', tierLine: '', traits: [], traitsNote: '', upgrades: [], mods: [] },
    couplings: [],
  };
  if (!place.known) return { ...place, ...bare, tier: UNKNOWN, description: UNKNOWN, rows: [] };
  const part = kind === 'parts' ? content.parts.get(id) : undefined;
  if (part) {
    const { tier, description, note = '' } = part;
    const rows = partRows(part, null, content, Infinity);
    return {
      ...place,
      ...bare,
      tier: tierLabel(tier),
      description,
      note,
      rows,
      tierLine: tierLine(tier),
      upgrades: (content.upgradesOf.get(id) ?? []).map(noteOf),
      mods: modsMet(id, content, record),
      couplings: couplingsFound(part, content, found),
    };
  }
  const enemy = content.enemies.get(id);
  if (!enemy) return { ...place, ...bare, tier: UNKNOWN, description: UNKNOWN, rows: [] };
  const { rank, description } = enemy;
  const traits = traitNotes(enemy, content);
  return {
    ...place,
    ...bare,
    tier: RANK_LABEL[rank],
    description,
    rows: enemyRows(enemy, content),
    traits,
    traitsNote: traits.length > 0 ? lateEliteNote(content) : '',
  };
}

/** How often you have met something, in words. */
export function timesText(kind: CodexKind, times: number): string {
  if (times === 0) return kind === 'parts' ? 'Not fitted yet' : 'Not destroyed yet';
  const often = times === 1 ? 'once' : times === 2 ? 'twice' : `${times} times`;
  return `${kind === 'parts' ? 'Fitted' : 'Destroyed'} ${often}`;
}
