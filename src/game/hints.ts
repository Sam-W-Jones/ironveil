import type { Tuning } from '../config/tuning';
import type { InputNames } from '../input/names';
import { abilityOf } from '../sim/abilities';
import { dashesLeft } from '../sim/dash';
import { actionFor } from '../sim/interact';
import type { Tally } from '../sim/tally';
import { statsOf, type World } from '../sim/world';

/**
 * Five short lines for someone new (plan, Phase 6), each shown when it first
 * matters and gone for good once you have done what it says. There is no
 * room to learn in: the first fight is one.
 */
interface Hint {
  readonly id: string;
  text(names: InputNames): string;
  /** Whether it matters now. */
  due(world: World, look: Tuning['hints']): boolean;
  /** How often you have done it, in this world. */
  count(tally: Tally, world: World): number;
}

const HINTS: readonly Hint[] = [
  {
    id: 'move',
    text: ({ walk }) => `${walk} to walk`,
    due: () => true,
    count: (_tally, { player }) => Number(Math.hypot(player.vx, player.vy) > 20),
  },
  {
    id: 'fire',
    text: ({ fire }) => `${fire} to fire`,
    due: ({ enemies }) => enemies.length > 0,
    count: ({ shots }) => shots,
  },
  {
    id: 'dash',
    text: ({ dash }) => `${dash} to dash. Bullets cannot hit you while you do`,
    due: (world, { nearBullet }) =>
      dashesLeft(world.player.dash, statsOf(world).dash) > 0 && bulletWithin(world, nearBullet),
    count: ({ dashes }) => dashes,
  },
  {
    id: 'refit',
    // The prompt under it names the key.
    text: () => 'You can fit this part to your mech',
    due: (world) => actionFor(world) === 'refit',
    count: ({ partsFitted }, { refit }) => partsFitted + Number(refit !== null),
  },
  {
    id: 'ability',
    text: ({ ability }) => `${ability} to use the part on your back`,
    due: (world, { nearBullet }) =>
      abilityOf(world.player, statsOf(world))?.charge === 1 &&
      bulletWithin(world, nearBullet * 1.5),
    count: ({ pulses, vents, aegisRaised, stills }) => pulses + vents + aegisRaised + stills,
  },
];

function bulletWithin({ player, enemyBullets }: World, reach: number): boolean {
  const { count, x, y, phantom } = enemyBullets;
  for (let i = 0; i < count; i++) {
    if (phantom[i] === 0 && Math.hypot(x[i]! - player.x, y[i]! - player.y) < reach) return true;
  }
  return false;
}

/** Chooses the line to show. One stays until it is done or stops mattering for a while. */
export class Hints {
  private readonly learnt: Set<string>;
  private world: World | null = null;
  /** How often each had been done when it was first looked at in this world. */
  private readonly before = new Map<string, number>();
  private shown: { readonly hint: Hint; left: number } | null = null;

  /** `learnt` are those done before, and `keep` is called with them all when there is another. */
  constructor(
    learnt: readonly string[],
    private readonly keep: (learnt: string[]) => void,
  ) {
    this.learnt = new Set(learnt);
  }

  /** The line to show now, or ''. Call it once a frame. */
  next(world: World, names: InputNames, look: Tuning['hints'], ms: number): string {
    if (this.world !== world) {
      this.world = world;
      this.before.clear();
      this.shown = null;
    }
    if (this.learnt.size >= HINTS.length) return '';
    for (const hint of HINTS) {
      if (this.learnt.has(hint.id)) continue;
      const count = hint.count(world.tally, world);
      const before = this.before.get(hint.id);
      if (before === undefined) this.before.set(hint.id, count);
      else if (count > before) this.learn(hint);
      else this.before.set(hint.id, count);
    }
    const due = HINTS.find((hint) => !this.learnt.has(hint.id) && hint.due(world, look));
    const { shown } = this;
    // It lingers, so that a bullet flying past does not make its line flicker.
    if (shown && shown.hint !== due) shown.left -= ms;
    if (due && (!shown || shown.hint === due || shown.left <= 0)) {
      this.shown = { hint: due, left: look.lingerMs };
    } else if (shown && shown.left <= 0) this.shown = null;
    return this.shown?.hint.text(names) ?? '';
  }

  private learn(hint: Hint): void {
    this.learnt.add(hint.id);
    if (this.shown?.hint === hint) this.shown = null;
    this.keep([...this.learnt]);
  }
}
