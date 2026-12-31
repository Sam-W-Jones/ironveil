import type { PartDef } from '../data/schemas';
import { buildWith, mechStats, type MechStats, type SlotName } from '../sim/build';
import { powerLeft } from '../sim/budget';
import { upgradedId, UPGRADE_MARK } from '../sim/madeParts';
import { assayOf } from '../sim/heaps';
import type { Refit } from '../sim/refit';
import {
  scrapIn,
  shownIn,
  stripRefusal,
  upgradeRefusal,
  upgradesFor,
  type Shown,
  type UpgradeRefusal,
} from '../sim/works';
import type { World } from '../sim/world';
import { fmt } from './bayStats';

/**
 * What the bay says of scrap and upgrades, for the part it shows (Phase 12).
 * Pure, like bayInfo.ts. Only a run has scrap, so only a run has any of it.
 */

/** One of the upgrades there is a choice of. */
export interface WorksChoice {
  readonly name: string;
  /** What it does, in a line. */
  readonly line: string;
  /** What it costs, why it cannot be made, or that one more press makes it. */
  readonly note: string;
  readonly enabled: boolean;
  /** Whether it was pressed once, and waits for the second. */
  readonly asked: boolean;
}

export interface BayWorks {
  /** The scrap you have. */
  readonly scrap: number;
  /** Stripping the part shown, or null when it cannot be: one on the mech has to come off first. */
  readonly strip: { readonly text: string; readonly asked: boolean } | null;
  readonly choices: readonly WorksChoice[];
  /** The upgrade the part shown has, or null. */
  readonly made: { readonly name: string; readonly line: string } | null;
  /** Why there is nothing to choose, or ''. */
  readonly none: string;
  /** What a screen reader is told of it as it changes, or ''. */
  readonly said: string;
}

/** A part's name without its upgrade's, which the bay has a mark and a line of its own for. */
export const bayName = (part: PartDef, { content }: Pick<World, 'content'>): string =>
  content.parts.get(part.id.split(UPGRADE_MARK)[0]!)?.name ?? part.name;

/** The mech as it would be with a part in this slot, whether or not that is allowed. */
export const statsWith = (
  { player, content, tuning }: World,
  slot: SlotName,
  partId: string,
  /** Whether the part would be offline. */
  offline: boolean,
): MechStats =>
  mechStats(buildWith(player.build, slot, partId, content), content, tuning, {
    ...player.armour.offline,
    [slot]: offline,
  });

/** What to say of a part that asks for more power than there is. */
export const needsPower = (world: World, slot: SlotName, partId: string): string =>
  `Needs ${lacksPower(world, slot, partId)} more power`;

function lacksPower(world: World, slot: SlotName, partId: string): string {
  const { budget } = statsWith(world, slot, partId, world.player.armour.offline[slot]);
  return fmt(Math.ceil(-powerLeft(budget) - 1e-9));
}

/** The part shown as the upgrade that was asked for would make it, or null with none asked for. */
export function askedPart(world: World, refit: Refit): PartDef | null {
  const { asked } = refit;
  const shown = typeof asked === 'number' ? shownIn(world, refit) : null;
  const def = shown && upgradesFor(world, shown.part)[asked as number];
  return def ? (world.content.parts.get(upgradedId(shown.part.id, def.id)) ?? null) : null;
}

const scrapWord = (amount: number): string => `${fmt(amount)} scrap`;

export function bayWorks(world: World, refit: Refit): BayWorks | null {
  const { run, content, tuning } = world;
  if (!run) return null;
  const shown = shownIn(world, refit);
  const nothing = { scrap: run.scrap, strip: null, choices: [], made: null, none: '', said: '' };
  if (!shown) return nothing;
  const { part } = shown;
  const { asked } = refit;
  const name = bayName(part, world);
  const stats = mechStats(world.player.build, content, tuning, world.player.armour.offline);
  // A prospector may make the first part stripped in a room worth more.
  const worth = scrapWord(scrapIn(part, tuning) * assayOf(world, stats));
  const cost = scrapWord(tuning.scrap.upgradeCost);
  const defs = upgradesFor(world, part);
  const made = part.upgrade === undefined ? undefined : content.upgrades.get(part.upgrade);
  const choices = defs.map((def, at): WorksChoice => {
    const refusal = upgradeRefusal(world, shown, refit.selected, at);
    return {
      name: def.name,
      line: def.line,
      note:
        asked === at
          ? `Press again: ${cost}`
          : (refusalNote(world, refit, shown, at, refusal) ?? cost),
      enabled: refusal === null,
      asked: asked === at,
    };
  });
  const strips = stripRefusal(world, shown) === null;
  return {
    ...nothing,
    strip: strips
      ? {
          text: asked === 'strip' ? `Press again: ${worth}` : `Strip for ${worth}`,
          asked: asked === 'strip',
        }
      : null,
    choices,
    made: made ? { name: made.name, line: made.line } : null,
    none: made || defs.length > 0 ? '' : noneFor(part),
    said: saidOf(asked, name, defs, worth, cost, made?.name),
  };
}

/** Why an upgrade cannot be made, in a few words, or null when it can. */
function refusalNote(
  world: World,
  { selected }: Refit,
  { part }: Shown,
  at: number,
  refusal: UpgradeRefusal | null,
): string | null {
  if (refusal === null) return null;
  const { upgradeCost } = world.tuning.scrap;
  const have = world.run?.scrap ?? 0;
  if (refusal === 'scrap') return `${scrapWord(upgradeCost)}, ${fmt(upgradeCost - have)} short`;
  if (refusal === 'power') {
    const id = upgradedId(part.id, upgradesFor(world, part)[at]!.id);
    // With what it costs, or you would not know what to save for.
    return `${scrapWord(upgradeCost)}, ${lacksPower(world, selected, id)} power short`;
  }
  return 'It does not fit';
}

const noneFor = ({ tier }: PartDef): string =>
  tier === 'veil' ? 'A Veil-touched part takes no upgrades.' : 'It has no upgrades.';

function saidOf(
  asked: Refit['asked'],
  name: string,
  defs: readonly { readonly name: string }[],
  worth: string,
  cost: string,
  made: string | undefined,
): string {
  if (asked === 'strip') return `Press again to strip ${name} for ${worth}.`;
  if (asked !== null) return `Press again to make ${defs[asked]?.name ?? 'it'} for ${cost}.`;
  return made === undefined ? '' : `${name} has ${made}.`;
}
