import { isDown } from '../sim/armour';
import { SLOT_NAMES } from '../sim/build';
import { isCalm, takeSnapshot } from '../sim/snapshot';
import { countOne } from '../sim/tally';
import { statsOf, type World } from '../sim/world';
import {
  addCounts,
  recordRun,
  RUN_VERSION,
  type PastRun,
  type Save,
  type SavedRun,
} from './record';
import type { SaveStore } from './saveStore';

/**
 * What a world may change in the record:
 * - `run`: everything. It takes the place of the run in progress, and is one
 *   of your runs once it ends;
 * - `codex`: only what you have met. For a run on a seed typed in the
 *   address, which may be a link you opened: it must not push out the run you
 *   had left, and a time on a map you knew is no record;
 * - `nothing`: for the sandbox, which hands out parts and enemies for the asking.
 */
export type Keeping = 'run' | 'codex' | 'nothing';

/** How often you have met each part and enemy, by id. */
export type Counts = Pick<Save, 'parts' | 'enemies'>;

/**
 * Moves what a world does into the record. It looks after every step, so that
 * no calm moment passes between two frames unseen, but what it finds is
 * written once a frame at most.
 *
 * What you meet goes in together with the run it was met in, so a fight left
 * halfway is as if it had never begun, and nothing in it counts twice.
 */
export class RunKeeper {
  private world: World | null = null;
  private keeping: Keeping = 'nothing';
  /** The tally's counts that are in the record already. */
  private fits: Record<string, number> = {};
  private kills: Record<string, number> = {};
  private pairs: Record<string, number> = {};
  /** The id the run is saved under. */
  private id = 0;
  /** The id of the run it takes the place of, or null for none. */
  private replaces: number | null = null;
  /** Where the run stood at the last save, or null before the first. */
  private place: readonly number[] | null = null;
  private over = false;
  private due = false;

  constructor(
    private readonly store: SaveStore,
    /** The fingerprint of the content the game plays with. */
    private readonly content: string,
  ) {}

  /** Follows a new world. What its mech starts with counts as fitted. */
  begin(world: World, keeping: Keeping): void {
    this.follow(world, keeping);
    this.place = null;
    this.replaces = this.store.save.run?.id ?? null;
    if (keeping === 'nothing') return;
    for (const slot of SLOT_NAMES) {
      const id = world.player.build[slot];
      if (id !== null) countOne(this.store.save.parts, id);
    }
    this.due = true;
  }

  /**
   * Whether what is being played is the run that is saved, or will be at its
   * next calm moment. It is not once another tab has ended that run, taken it
   * up, or begun one of its own: from then on this one counts as a run from a
   * link.
   */
  get keepsRun(): boolean {
    if (this.world === null || this.keeping !== 'run') return false;
    const saved = this.store.save.run?.id ?? null;
    return saved === (this.place === null ? this.replaces : this.id);
  }

  /** Lets go of the world, and of whatever has happened in it since the last save. */
  leave(): void {
    this.world = null;
  }

  /**
   * Follows a saved run that has been taken up again: what it holds is in the
   * record. It gets a new id at once, so that a tab where it was left behind
   * does not write its older state over this one.
   */
  resume(world: World, saved: SavedRun): void {
    this.follow(world, 'run');
    this.place = placeOf(world);
    this.store.save.run = { ...saved, id: this.id };
    this.store.write();
  }

  private follow(world: World, keeping: Keeping): void {
    this.world = world;
    this.id = crypto.getRandomValues(new Uint32Array(1))[0];
    this.keeping = keeping;
    this.over = false;
    this.setCounted(world);
  }

  /** Call after every step of the world. */
  step(): void {
    const { world, keeping, place, store } = this;
    if (!world?.run || keeping === 'nothing' || this.over) return;
    const { run } = world;
    if (run.ended) {
      this.over = true;
      this.count(world);
      const { seed, ended, sector, stats, level, buildId } = run;
      const { steps, kills } = stats;
      const down = isDown(world.player.armour);
      const cause = stats.lastHit?.enemyId ?? undefined;
      const past: PastRun = {
        ...{ seed, won: ended === 'won', sector: sector + 1, steps, kills, level, buildId },
        // Only a mech that was put down was destroyed by something.
        ...(ended === 'lost' && down && cause !== undefined && { by: cause }),
        quit: ended === 'lost' && !down,
        exposure: Math.round(statsOf(world).exposure),
      };
      if (this.keepsRun) recordRun(store.save, past);
      return;
    }
    if ((place && isAt(world, place)) || !isCalm(world)) return;
    // Asked before this moment counts as saved.
    const state = this.keepsRun && takeSnapshot(world);
    this.place = placeOf(world);
    this.count(world);
    const { id, content } = this;
    if (state) store.save.run = { version: RUN_VERSION, id, content, state };
  }

  /** Call once a frame: writes what the frame's steps added, if they did. */
  flush(): void {
    if (!this.due) return;
    this.due = false;
    this.store.write();
  }

  /** How often you have met each thing, with what has happened since the last save. */
  counts(): Counts {
    const { world, keeping, store, fits, kills } = this;
    const parts = { ...store.save.parts };
    const enemies = { ...store.save.enemies };
    if (world && keeping !== 'nothing') {
      addCounts(parts, world.tally.fitsOf, fits);
      addCounts(enemies, world.tally.killsOf, kills);
    }
    return { parts, enemies };
  }

  /** The couplings you have found, counted the same way. */
  couplings(): Readonly<Record<string, number>> {
    const { world, keeping, store, pairs } = this;
    const found = { ...store.save.couplings };
    if (world && keeping !== 'nothing') addCounts(found, world.tally.couplingsOf, pairs);
    return found;
  }

  private count(world: World): void {
    Object.assign(this.store.save, this.counts(), { couplings: this.couplings() });
    this.setCounted(world);
    this.due = true;
  }

  private setCounted({ tally }: World): void {
    this.fits = { ...tally.fitsOf };
    this.kills = { ...tally.killsOf };
    this.pairs = { ...tally.couplingsOf };
  }
}

/** What tells one moment worth saving from the next: another room, a room won, a refit, a repair. */
const PLACE: readonly ((world: World) => number)[] = [
  ({ run }) => run?.sector ?? 0,
  ({ run }) => run?.roomId ?? 0,
  // A room you come back to before its fight began is a new visit.
  ({ tally }) => tally.doorsOpened,
  ({ run }) => run?.stats.roomsCleared ?? 0,
  ({ tally }) => tally.partsFitted,
  ({ tally }) => tally.partsStripped,
  ({ tally }) => tally.partsUpgraded,
  ({ tally }) => tally.repairs,
  // Counts every part put on the floor: one a refit took out, too.
  ({ floor }) => floor.nextId,
];

const placeOf = (world: World): number[] => PLACE.map((read) => read(world));

const isAt = (world: World, place: readonly number[]): boolean =>
  PLACE.every((read, i) => read(world) === place[i]);
