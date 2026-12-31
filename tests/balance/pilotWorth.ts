import type { Content } from '../../src/data/content';
import type { PartDef } from '../../src/data/schemas';
import { armDps } from '../../src/bay/gunDamage';
import { SLOT_NAMES, type SlotName } from '../../src/sim/build';
import { upgradedId } from '../../src/sim/madeParts';
import { isMelee } from '../../src/sim/meleeStats';
import type { World } from '../../src/sim/world';
import { upgradeRefusal, upgradesFor } from '../../src/sim/works';

/**
 * What a part is worth to the pilot: a rough guess from its numbers, not from
 * its name, so that new parts need no code.
 */

/** Utility of the heads and backs, by what they do. Rough: a sense of how much each helps a player who stays alive. */
const SYSTEMS: Readonly<Record<string, number>> = {
  scanner: 3,
  tracker: 3,
  prospector: 1,
  coolant: 3,
  sight: 3,
  pulse: 6,
  jets: 4,
  vent: 3,
  aegis: 6,
  stillness: 5,
  rush: 3,
};

/** What a second of a melee arm's blows is worth beside a gun's: it does as much only while something is in its reach. */
const MELEE = 0.4;

/** What a part is worth. An arm that cannot be aimed at what is far off is worth less than one that can. */
export function worth(part: PartDef | undefined, content: Content): number {
  if (!part) return 0;
  switch (part.slot) {
    case 'core':
      return part.pips * 30 + part.heatCapacity * 0.25 + part.coolRate * 1.5 + part.powerSupply * 2;
    case 'legs':
      return (
        part.moveSpeed * 0.2 +
        part.dash.distance * 0.1 +
        (part.dash.charges ?? 1) * 8 -
        part.dash.cooldownMs * 0.006 +
        part.carry
      );
    case 'arm': {
      const pattern = part.patternId ? content.patterns.get(part.patternId) : undefined;
      const hits = pattern ? pattern.bulletsPerVolley * pattern.damage : 0;
      // A charge that ends in a blow is no gun's.
      const melee = isMelee(part);
      const dps = melee
        ? armDps(part, content)
        : part.charge
          ? part.charge.fullDamage * part.fireRate * 0.8
          : hits * (part.fireRate ?? 0);
      const heat = Math.max(1, (part.heatPerShot ?? 0) * (part.fireRate ?? 0));
      const kind = melee ? MELEE : part.auto ? 0.5 : part.shield ? 0.2 : pattern?.lob ? 0.7 : 1;
      return dps * Math.min(1, 40 / heat) * kind;
    }
    default:
      return SYSTEMS[part.behaviour] ?? 1;
  }
}

/** An upgrade to make: of the part in this slot, the one at this place in its list. */
export interface Bettering {
  readonly slot: SlotName;
  readonly at: number;
}

/** What an upgrade is taken to add beside what `worth` can tell of it, as a share of the part's worth. */
const UNSEEN = 0.1;

/** The upgrade it could make now that adds most to what it wears, as a share of the part's worth, or null for none. */
export function bestUpgrade(world: World): Bettering | null {
  const { player, content } = world;
  let best: Bettering | null = null;
  let most = 0;
  for (const slot of [...SLOT_NAMES].sort((a, b) => first(a) - first(b))) {
    const part = content.parts.get(player.build[slot] ?? '');
    if (!part) continue;
    const now = worth(part, content);
    upgradesFor(world, part).forEach((def, at) => {
      if (upgradeRefusal(world, { part, item: null }, slot, at) !== null) return;
      const after = worth(content.parts.get(upgradedId(part.id, def.id)), content);
      const gain = (after - now) / Math.max(1, now) + UNSEEN;
      if (gain <= most) return;
      most = gain;
      best = { slot, at };
    });
  }
  return best;
}

/** Of two that add as much, the arms come first: they end the fight. */
const first = (slot: SlotName): number => (slot === 'leftArm' || slot === 'rightArm' ? 0 : 1);
