import type { PartDef } from '../data/schemas';
import { SLOT_NAMES, type MechStats, type SlotName } from '../sim/build';
import { isSide } from '../sim/couplings';
import type { Refit } from '../sim/refit';
import { worksWith } from '../sim/together';
import type { World } from '../sim/world';
import { bayName } from './worksInfo';

/**
 * What the bay says of parts that go together (Phase 12): what the part shown
 * works with of what you wear, and the couplings that hold on the mech. One
 * you have never made is told of only once it holds.
 */

/** A coupling that holds, for the words beside the mech. */
export interface BayCoupling {
  readonly id: string;
  readonly name: string;
  readonly line: string;
  /** Whether you had never made it before this visit. */
  readonly found: boolean;
}

/** Two fitted parts that work together, to join with a line. */
export interface BayJoin {
  readonly slots: readonly [SlotName, SlotName];
  /** Whether it is a coupling. */
  readonly coupling: boolean;
}

export interface BayPairs {
  /** What the part shown goes with, in a line, or ''. */
  readonly works: string;
  readonly held: readonly BayCoupling[];
  readonly joins: readonly BayJoin[];
}

type Worn = Readonly<Record<SlotName, PartDef | null>>;

export function bayPairs(
  world: World,
  { selected }: Refit,
  shown: PartDef | null,
  stats: MechStats,
  known: ReadonlySet<string>,
): BayPairs {
  const { player, content } = world;
  const worn = {} as Record<SlotName, PartDef | null>;
  for (const slot of SLOT_NAMES) {
    const id = player.build[slot];
    worn[slot] = id === null ? null : (content.parts.get(id) ?? null);
  }
  return {
    works: shown ? wordsFor(world, shown, { ...worn, [selected]: shown }, selected, known) : '',
    held: stats.couplings.map(({ def: { id, name, line } }) => ({
      ...{ id, name, line },
      found: !known.has(id),
    })),
    joins: [
      ...stats.couplings.map(({ slots }) => ({ slots, coupling: true })),
      ...familyJoins(worn, player.armour.offline),
    ],
  };
}

/** The part shown, with whatever it would work with as part of this mech. */
function wordsFor(
  world: World,
  shown: PartDef,
  worn: Worn,
  at: SlotName,
  known: ReadonlySet<string>,
): string {
  const others = SLOT_NAMES.filter((slot) => slot !== at).flatMap((slot) => worn[slot] ?? []);
  const arms = [...others, shown].filter(({ slot }) => slot === 'arm');
  const partners = others.filter(
    (other) => worksWith(shown, other, arms) || worksWith(other, shown, arms),
  );
  const lines: string[] = [];
  if (partners.length > 0) lines.push(`Works with your ${namesOf(partners, world)}.`);
  else if ('alone' in shown && shown.alone) lines.push(shown.alone);
  const { couplings, patterns } = world.content;
  for (const { id, name, parts } of couplings.values()) {
    if (!known.has(id)) continue;
    const [one, two] = parts;
    const other = others.find(
      (part) =>
        (isSide(one, shown, patterns) && isSide(two, part, patterns)) ||
        (isSide(two, shown, patterns) && isSide(one, part, patterns)),
    );
    if (other) lines.push(`Makes ${name} with your ${bayName(other, world)}.`);
  }
  return lines.join(' ');
}

/** Names in a row: "Missile pod and Siege mortar". Two of one part are named once. */
function namesOf(parts: readonly PartDef[], world: World): string {
  const names = [...new Set(parts.map((part) => bayName(part, world)))];
  const last = names.pop()!;
  return names.length === 0 ? last : `${names.join(', ')} and ${last}`;
}

/** The heads and back parts that work with an arm you wear, while both work. */
function familyJoins(worn: Worn, offline: Readonly<Record<SlotName, boolean>>): BayJoin[] {
  const working = SLOT_NAMES.filter((slot) => worn[slot] !== null && !offline[slot]);
  const arms = working.flatMap((slot) => (worn[slot]!.slot === 'arm' ? [worn[slot]!] : []));
  return working.flatMap((slot) =>
    working
      .filter((arm) => arm !== slot && worksWith(worn[slot]!, worn[arm]!, arms))
      .map((arm): BayJoin => ({ slots: [slot, arm], coupling: false })),
  );
}
