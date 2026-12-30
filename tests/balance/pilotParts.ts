import type { PartDef } from '../../src/data/schemas';
import { fitRefusal, SLOT_NAMES, slotKinds, type SlotName } from '../../src/sim/build';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import type { Refit } from '../../src/sim/refit';
import type { World } from '../../src/sim/world';
import { RunWalker } from './runWalk';

/**
 * What the pilot fits. It looks at every part on the floor and every slot it
 * would go in, and takes the one that gains most, while any gains: a person
 * would too. The worth of a part is a rough guess from its numbers, not from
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

/** What a part is worth in a slot. A part that cannot fire bullets is worth little in an arm. */
export function worth(
  part: PartDef | undefined,
  patterns: ReadonlyMap<string, { bulletsPerVolley: number; damage: number; lob?: unknown }>,
): number {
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
      const pattern = part.patternId ? patterns.get(part.patternId) : undefined;
      const hits = pattern ? pattern.bulletsPerVolley * pattern.damage : 0;
      const dps = part.charge
        ? part.charge.fullDamage * part.fireRate * 0.8
        : hits * (part.fireRate ?? 0);
      const heat = Math.max(1, (part.heatPerShot ?? 0) * (part.fireRate ?? 0));
      const kind = part.auto ? 0.5 : part.sweep ? 0.4 : part.shield ? 0.2 : pattern?.lob ? 0.7 : 1;
      return dps * Math.min(1, 40 / heat) * kind;
    }
    default:
      return SYSTEMS[part.behaviour] ?? 1;
  }
}

/** The walker, with a bay that picks the best fitting rather than the nearest part. */
export class PilotWalker extends RunWalker {
  private spent = 0;

  /** With `fixed`, it keeps the parts it began with. */
  constructor(
    world: World,
    straight: boolean,
    private readonly fixed = false,
  ) {
    super(world, straight);
  }

  private bayFor: Refit | null = null;

  protected override refitInput(refit: Refit): PlayerInput {
    if (this.bayFor !== refit) {
      this.bayFor = refit;
      this.spent = 0;
    }
    this.spent += 1;
    // Still opening or closing: the bay takes no keys.
    if (refit.closing !== null) return NO_INPUT;
    const want = this.best();
    if (!want || this.spent > 60) return { ...NO_INPUT, leave: true };
    if (refit.selected !== want.slot) return { ...NO_INPUT, pickSlot: want.slot };
    if (refit.salvageId !== want.id) return { ...NO_INPUT, browse: 1 };
    return { ...NO_INPUT, confirm: true };
  }

  /** The part on the floor and the slot for it that gain most, or null when none gains. */
  private best(): { id: number; slot: SlotName } | null {
    if (this.fixed) return null;
    const { player, content, floor } = this.world;
    const { patterns, parts } = content;
    let best: { id: number; slot: SlotName } | null = null;
    let most = 0;
    const kinds = slotKinds(player.build, parts);
    for (const item of floor.items) {
      const part = parts.get(item.partId);
      if (!part || item.offline) continue;
      for (const slot of SLOT_NAMES) {
        if (kinds[slot] !== part.slot) continue;
        if (fitRefusal(player.build, slot, item.partId, content) !== null) continue;
        const now = player.build[slot];
        const gain = worth(part, patterns) - worth(now ? parts.get(now) : undefined, patterns);
        // A swap must be worth the trouble, and must leave a gun that can be fired.
        const need = now === null ? 0.5 : 0.1 * worth(parts.get(now), patterns) + 1;
        if (gain < need || gain <= most || !this.gunAfter(slot, item.partId)) continue;
        most = gain;
        best = { id: item.id, slot };
      }
    }
    return best;
  }

  private gunAfter(slot: SlotName, partId: string): boolean {
    const { player, content } = this.world;
    const after = { ...player.build, [slot]: partId };
    return [after.leftArm, after.rightArm].some((id) => {
      const arm = content.parts.get(id ?? '');
      return arm?.slot === 'arm' && arm.patternId !== undefined && !arm.auto;
    });
  }
}
