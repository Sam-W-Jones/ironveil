import type { Content } from '../../src/data/content';
import type { CouplingSide, PartDef } from '../../src/data/schemas';
import { DEFAULT_BUILD_ID, slotKinds, slotsFor, type Build } from '../../src/sim/build';
import { isPlain, upgradedId } from '../../src/sim/madeParts';
import { SLOT_NAMES, type SlotName } from '../../src/sim/slots';

/**
 * The machines of the pairs test (plan, Phase 12, section 7): every strange
 * part with every other, with every upgrade, and with every head, back part and
 * coupling. The whole table was played once by a script; the unit tests play a
 * sample of it that a seed picks.
 */

export interface Machine {
  readonly name: string;
  readonly build: Build;
}

/** The parts a run seldom gives: rare and Veil-touched, and each one changes the mech. */
export const STRANGE = [
  ...['held-breath', 'lean-core', 'open-frame', 'unison-frame', 'fold-legs', 'weightless'],
  ...['orrery', 'homecoming', 'sinkhole', 'borrowed-hand', 'intake', 'afterthought'],
  ...['opposite-number', 'exchange'],
] as const;

/** A part to stand for each side of a coupling that several may be. */
const sideOf = ({ part, family }: CouplingSide): string =>
  part ?? (family === undefined ? 'siege-mortar' : 'arc-blade');

/**
 * A build that wears all of these, or null when no mech can. The core is one of
 * them, or else the plainest that has the room. With no arm among them it gets
 * a gun, and otherwise nothing more, so that what it can do is theirs.
 */
export function wearing(content: Content, ids: readonly string[]): Build | null {
  const defs = ids.map((id) => content.parts.get(id)!);
  const plain = content.builds.get(DEFAULT_BUILD_ID)!.slots;
  const own = defs.find(({ slot }) => slot === 'core');
  const cores = own ? [own.id] : [plain.core, 'open-frame', 'unison-frame'];
  for (const core of cores) {
    const build = placed({ ...plain, core }, defs, content);
    if (build) return build;
  }
  return null;
}

function placed(from: Build, defs: readonly PartDef[], content: Content): Build | null {
  const build: Build = { ...from, leftArm: null, rightArm: null, head: null, back: null };
  const taken = new Set<SlotName>();
  for (const { id, slot: kind } of defs) {
    const fits = slotsFor(kind, build, content.parts).find(
      (slot) => !taken.has(slot) && slotKinds(build, content.parts)[slot] === kind,
    );
    if (!fits) return null;
    taken.add(fits);
    build[fits] = id;
  }
  if (!defs.some(({ slot }) => slot === 'arm')) build.leftArm = 'autocannon';
  return build;
}

/** The whole table. A pair no mech can wear is left out of it. */
export function pairTable(content: Content): Machine[] {
  const machines: Machine[] = [];
  const add = (kind: string, ...ids: string[]): void => {
    const build = wearing(content, ids);
    if (build) machines.push({ name: `${kind}: ${ids.join(' + ')}`, build });
  };
  const plain = [...content.parts.values()].filter(
    (part) => isPlain(part) && !STRANGE.some((id) => id === part.id),
  );
  STRANGE.forEach((one, i) => {
    for (const other of STRANGE.slice(i + 1)) add('two', one, other);
    for (const { slot, id } of plain) if (slot === 'head' || slot === 'back') add(slot, one, id);
    for (const { id, part } of content.upgrades.values()) add('upgrade', one, upgradedId(part, id));
    for (const { id, parts } of content.couplings.values()) add(id, one, ...parts.map(sideOf));
  });
  return machines;
}

/** A whole machine with a strange part in it and no slot empty, by a run of random numbers. */
export function anyMachine(content: Content, int: (from: number, to: number) => number): Machine {
  const pick = <T>(from: readonly T[]): T => from[int(0, from.length - 1)];
  const all = [...content.parts.values()].filter(isPlain);
  const strange = content.parts.get(pick(STRANGE))!;
  const cores = all.filter(({ slot }) => slot === 'core');
  for (;;) {
    const build = { ...content.builds.get(DEFAULT_BUILD_ID)!.slots };
    build.core = strange.slot === 'core' ? strange.id : pick(cores).id;
    const kinds = slotKinds(build, content.parts);
    const [first] = SLOT_NAMES.filter((slot) => kinds[slot] === strange.slot);
    if (!first) continue;
    for (const slot of SLOT_NAMES) {
      if (slot === 'core') continue;
      const { id } = pick(all.filter((part) => part.slot === kinds[slot]));
      const upgrades = content.upgradesOf.get(id) ?? [];
      const chosen = int(0, upgrades.length);
      build[slot] = chosen < upgrades.length ? upgradedId(id, upgrades[chosen].id) : id;
    }
    build[first] = strange.id;
    return { name: `any: ${Object.values(build).join(' ')}`, build };
  }
}
