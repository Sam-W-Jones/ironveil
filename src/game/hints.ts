import type { Tuning } from '../config/tuning';
import type { InputNames } from '../input/names';
import { abilitiesOf } from '../sim/abilities';
import { offlineSlots } from '../sim/armour';
import { dashesLeft, type DashSettings } from '../sim/dash';
import { isLocked } from '../sim/doors';
import { actionFor } from '../sim/interact';
import { currentRoom } from '../sim/runState';
import type { Tally } from '../sim/tally';
import { statsOf, type World } from '../sim/world';
import { wordMs } from '../ui/wordsRule';
import { signsShown } from './doorSigns';
import { isPaid, signOf, type SignId } from './signs';

/**
 * Short lines for someone new (plans, Phases 6 to 8), each shown when it first
 * matters and gone for good once you have done what it says and had time to
 * read it. One that only tells you something needs that time alone. There is
 * no room to learn in: the first fight is one. A hint whose thing never comes
 * up is passed over, so it never holds back the rest.
 */
export interface Hint {
  readonly id: string;
  text(names: InputNames, world: World): string;
  /** Whether it matters now. */
  due(world: World, look: Tuning['hints']): boolean;
  /** Whether it would be wrong to show it now: it goes at once, however recently it was due. */
  barred?(world: World, look: Tuning['hints']): boolean;
  /** Hints that say the same more loosely: they are done with once this is. */
  covers?: readonly string[];
  /** Hints that, once done, make this one pointless: it is passed over. */
  after?: readonly string[];
  /** How often you have done it, in this world. Left out for one that only tells you something. */
  count?(tally: Tally, world: World): number;
}

export const HINTS: readonly Hint[] = [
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
    // A weight that swings and a saw that bites are no shots, but each arm counts them.
    count: ({ shots, armShots }) => Math.max(shots, ...Object.values(armShots)),
  },
  {
    id: 'dash',
    text: ({ dash }, world) => `${dash} to dash. ${dashCover(statsOf(world).dash)}`,
    due: (world, { nearBullet }) =>
      dashesLeft(world.player.dash, statsOf(world).dash) > 0 && bulletWithin(world, nearBullet),
    count: ({ dashes }) => dashes,
  },
  {
    id: 'refit',
    // The prompt under it names the key.
    text: () => 'A part on the floor can be fitted to your mech',
    due: (world) => world.floor.items.length > 0 && actionFor(world) === 'refit',
    // At the lift it would point at a part you are about to leave.
    barred: (world, look) => nearLift(world, look.liftNear),
    count: ({ partsFitted }, { refit }) => partsFitted + Number(refit !== null),
  },
  {
    id: 'ability',
    // Some cores and heads take them in other slots, and Q uses all of them at once.
    text: ({ ability }, world) =>
      `${ability} to use ${usable(world) > 1 ? 'all your back parts' : 'the part on your back'}`,
    due: (world, { nearBullet }) =>
      abilitiesOf(world.player, statsOf(world)).some((a) => !a.passive && a.charge === 1) &&
      bulletWithin(world, nearBullet * 1.5),
    count: ({ pulses, vents, aegisRaised, stills, rushes, strange, moments }) => {
      const { lift = 0, sent = 0 } = moments;
      return pulses + vents + aegisRaised + stills + rushes + strange.exchanges + lift + sent;
    },
  },
  {
    id: 'guard',
    text: () => 'Melee hits build guard. One segment takes one hit',
    due: ({ player }) => player.guard.segments > 0,
  },
  {
    id: 'offline',
    text: () => 'A part is offline. A repair prize or a salvage bay can mend it',
    due: ({ player }) => offlineSlots(player.armour).some((slot) => player.build[slot] !== null),
    count: ({ repairs }) => repairs,
  },
  {
    id: 'lift',
    text: (_names, { run, content }) =>
      run && run.sector >= content.sectors.length - 1
        ? 'The lift ends the run'
        : 'The lift goes down to the next sector',
    due: (world, look) => nearLift(world, look.liftNear),
    count: ({ liftRides }) => liftRides,
  },
  {
    id: 'signs',
    text: () => 'The sign at each door shows what its fight pays',
    // The first open doors with a fight behind them that pays, most often those of the first room.
    due: (world) => signsUp(world) && doorsOut(world).some(isPaid),
    barred: (world) => !signsUp(world),
  },
  {
    id: 'locked',
    text: () => 'The doors stay locked until the room is clear',
    // A push at a locked door in this room: the one time it matters, and said once.
    due: ({ run }) => run !== null && !run.ended && run.knockSide !== null && isLocked(run),
    barred: ({ run }) => run === null || !isLocked(run),
    // Its more general sibling below says the same, and shows only in the start room before any fight.
    covers: ['aim'],
    after: ['aim'],
  },
  {
    id: 'aim',
    text: () => 'Clear a room to open its doors. The boss is at the far end',
    // The start room of the first sector, until you have cleared a room.
    due: ({ run }) => run !== null && run.sector === 0 && run.roomId === 0 && !run.ended,
    count: ({ roomsCleared }) => roomsCleared,
  },
  {
    id: 'graze',
    text: (_names, world) =>
      usable(world) > 0
        ? 'A near miss cools your arms and speeds up your back part'
        : 'A near miss cools your arms',
    due: ({ grazes }) => grazes.length > 0,
  },
];

/** How many parts Q uses. */
const usable = (world: World): number =>
  abilitiesOf(world.player, statsOf(world)).filter(({ passive }) => !passive).length;

/** Whether the doors are open and their signs show. */
const signsUp = (world: World): boolean => signsShown(world, world.tuning.runHud) > 0;

/** The signs of the rooms behind this room's doors. */
function doorsOut({ run }: World): (SignId | null)[] {
  if (!run) return [];
  return Object.values(currentRoom(run).doors).map((id) =>
    signOf(run.map.rooms[id]!, run.rooms[id]),
  );
}

/** What the dash does for you, by what is so of the legs fitted. */
function dashCover({ invulnMs, durationMs }: DashSettings): string {
  if (invulnMs <= 0) return 'Bullets can still hit you during this dash';
  if (invulnMs < durationMs) return 'Only the start of the dash is safe';
  return 'Nothing can hit you while you dash';
}

/** Whether the mech is within `reach` of an open lift. */
function nearLift({ run, player }: World, reach: number): boolean {
  if (!run?.lift || run.ended) return false;
  return Math.hypot(run.lift.x - player.x, run.lift.y - player.y) <= reach;
}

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
  /** `age` is how long it has been up, in ms: it stays at least as long as the words' rule asks, whatever stops mattering. */
  private shown: { readonly hint: Hint; left: number; age: number; text: string } | null = null;
  /** How long each that only tells you something has been up, in ms. */
  private readonly told = new Map<Hint, number>();
  private tick = 0;

  /** `learnt` are those done before, and `keep` is called with them all when there is another. */
  constructor(
    learnt: readonly string[],
    private readonly keep: (learnt: string[]) => void,
    private readonly words: Tuning['words'],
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
    if (!this.shown && HINTS.every(({ id }) => this.learnt.has(id))) return '';
    for (const hint of HINTS) {
      if (this.learnt.has(hint.id) || !hint.count) continue;
      const count = hint.count(world.tally, world);
      const before = this.before.get(hint.id);
      if (before === undefined) this.before.set(hint.id, count);
      else if (count > before) this.learn(hint);
      else this.before.set(hint.id, count);
    }
    if (this.shown?.hint.barred?.(world, look)) this.shown = null;
    // Under a menu no time passes, and you cannot read it.
    if (world.tick !== this.tick) {
      if (this.shown) this.shown.age += ms;
      this.tell(ms, look);
    }
    this.tick = world.tick;
    // One that only tells you something stays until it is told, though what brought it up has passed.
    const telling = this.shown?.hint.count ? null : this.shown?.hint;
    const due = HINTS.find(
      (hint) =>
        !this.learnt.has(hint.id) &&
        !hint.after?.some((id) => this.learnt.has(id)) &&
        !hint.barred?.(world, look) &&
        (hint === telling || hint.due(world, look)),
    );
    const { shown } = this;
    // It lingers, so that a bullet flying past does not make its line flicker, and it is never up for less than it takes to read.
    if (shown && shown.hint !== due) shown.left -= ms;
    const read = !shown || shown.age >= wordMs(shown.text, this.words);
    if (due && (!shown || shown.hint === due || (shown.left <= 0 && read))) {
      const same = shown?.hint === due;
      this.shown = { hint: due, left: look.lingerMs, age: same ? shown.age : 0, text: '' };
    } else if (shown && shown.left <= 0 && read) this.shown = null;
    const text = this.shown?.hint.text(names, world) ?? '';
    if (this.shown) this.shown.text = text;
    return text;
  }

  /** Counts the time a line that only tells you something has been up, and is done with it once it is enough. */
  private tell(ms: number, { tellMs }: Tuning['hints']): void {
    const hint = this.shown?.hint;
    if (!hint || hint.count) return;
    const told = (this.told.get(hint) ?? 0) + ms;
    this.told.set(hint, told);
    if (told >= Math.max(tellMs, wordMs(this.shown?.text ?? '', this.words))) this.learn(hint);
  }

  private learn(hint: Hint): void {
    this.learnt.add(hint.id);
    for (const id of hint.covers ?? []) this.learnt.add(id);
    // Done the moment it came up, it would be gone before it was read: it stays for the rest of its time, and no longer.
    if (this.shown?.hint === hint) this.shown.left = 0;
    this.keep([...this.learnt]);
  }
}
