import { fitRefusal, SLOT_NAMES, slotKinds, type SlotName } from '../../src/sim/build';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { partsFor, type Refit } from '../../src/sim/refit';
import { scrapIn } from '../../src/sim/works';
import type { World } from '../../src/sim/world';
import { bestUpgrade, worth } from './pilotWorth';
import { RunWalker } from './runWalk';

/**
 * What the pilot does in the bay. It looks at every part on the floor and every
 * slot it would go in, and fits the one that gains most, while any gains: a
 * person would too. What is left it strips, and with the scrap it upgrades what
 * it wears.
 */

/** The most steps it spends in the bay, so that nothing it cannot do holds it there. */
const LONG = 240;

/** What the bay may show: a slot, and a part on the floor for it, or null for the one it wears there. */
interface Pick {
  readonly slot: SlotName;
  readonly id: number | null;
}

/** The walker, with a bay that picks the best fitting rather than the nearest part. */
export class PilotWalker extends RunWalker {
  private spent = 0;
  private bayFor: Refit | null = null;
  /** The scrap it had left when it last left the bay: with no more than that there is nothing new to make. */
  private left = 0;

  /** With `fixed`, it keeps the parts it began with, and as they were. */
  constructor(
    world: World,
    straight: boolean,
    private readonly fixed = false,
  ) {
    super(world, straight);
  }

  /** It opens the bay for a part it has not seen, or for an upgrade it can pay for. */
  protected override wantsBay(): boolean {
    if (super.wantsBay()) return true;
    const { run } = this.world;
    return !this.fixed && run !== null && run.scrap > this.left && bestUpgrade(this.world) !== null;
  }

  protected override refitInput(refit: Refit): PlayerInput {
    if (this.bayFor !== refit) {
      this.bayFor = refit;
      this.spent = 0;
    }
    this.spent += 1;
    // Still opening or closing: the bay takes no keys.
    if (refit.closing !== null) return NO_INPUT;
    const does = this.fixed || this.spent > LONG ? null : this.next(refit);
    if (does) return { ...NO_INPUT, ...does };
    this.left = this.world.run?.scrap ?? 0;
    return { ...NO_INPUT, leave: true };
  }

  /** The next key to press, or null once there is nothing left to do. A strip and an upgrade are asked for twice. */
  private next(refit: Refit): Partial<PlayerInput> | null {
    const fit = this.best();
    if (fit) return show(refit, fit) ?? { confirm: true };
    const spare = this.spare();
    if (spare) return show(refit, spare) ?? { strip: true };
    const better = bestUpgrade(this.world);
    return better && (show(refit, { slot: better.slot, id: null }) ?? { upgrade: better.at });
  }

  /** The part on the floor and the slot for it that gain most, or null when none gains. */
  private best(): Pick | null {
    const { player, content, floor } = this.world;
    const { parts } = content;
    let best: Pick | null = null;
    let most = 0;
    const kinds = slotKinds(player.build, parts);
    for (const item of floor.items) {
      const part = parts.get(item.partId);
      if (!part || item.offline) continue;
      for (const slot of SLOT_NAMES) {
        if (kinds[slot] !== part.slot) continue;
        if (fitRefusal(player.build, slot, item.partId, content) !== null) continue;
        const now = player.build[slot];
        const worn = now ? worth(parts.get(now), content) : 0;
        const gain = worth(part, content) - worn;
        // A swap must be worth the trouble, and must leave a gun that can be fired.
        const need = now === null ? 0.5 : 0.1 * worn + 1;
        if (gain < need || gain <= most || !this.hasGun({ [slot]: item.partId })) continue;
        most = gain;
        best = { id: item.id, slot };
      }
    }
    return best;
  }

  /** The part on the floor that comes to most scrap, and a slot whose list has it. A bay's offers go together, so the dearest is first. */
  private spare(): Pick | null {
    const { world } = this;
    if (!world.run) return null;
    const scrap = (id: string): number => {
      const part = world.content.parts.get(id);
      return part ? scrapIn(part, world.tuning) : 0;
    };
    const lying = [...world.floor.items].sort((a, b) => scrap(b.partId) - scrap(a.partId));
    for (const { id } of lying) {
      const slot = SLOT_NAMES.find((each) => partsFor(world, each).some((item) => item.id === id));
      if (slot) return { slot, id };
    }
    return null;
  }
}

/** The key that brings the bay nearer to showing this, or null when it does. */
function show(refit: Refit, { slot, id }: Pick): Partial<PlayerInput> | null {
  if (refit.selected !== slot) return { pickSlot: slot };
  return refit.salvageId === id ? null : { browse: 1 };
}
