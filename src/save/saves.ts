import type * as z from 'zod';
import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import type { Build } from '../sim/build';
import { resumeRun } from '../sim/snapshot';
import { createWorld, type World, type WorldOptions } from '../sim/world';
import { isMade } from '../data/mods';
import { broughtUp, isOlder } from './olderRuns';
import { fingerprint, type PastRun, type SavedRun } from './record';
import { RunKeeper, type Counts, type Keeping } from './runKeeper';
import type { SaveStore } from './saveStore';

/** What a new run starts from. */
export interface NewRun extends Pick<
  WorldOptions,
  'seed' | 'mode' | 'stress' | 'build' | 'buildId' | 'level'
> {
  /** What it may change in the record: everything when left out. The sandbox changes nothing, whatever this says. */
  readonly keeping?: Keeping;
}

/** A run left in progress, as a menu may describe it. */
export interface WaitingRun {
  readonly seed: number;
  /** Counted from 1, of how many. */
  readonly sector: number;
  readonly sectors: number;
  /** The sector's name. */
  readonly place: string;
  /** How long it has gone on, in steps: clockText in src/menu/summaryModel.ts writes it out. */
  readonly steps: number;
  readonly kills: number;
  /** The threat level it is played at. */
  readonly level: number;
  /** What the mech wears. */
  readonly build: Build;
}

/** What is kept of all your runs. */
export interface Totals {
  readonly runs: number;
  readonly wins: number;
  /** The fastest win, in steps, or null before the first. */
  readonly best: number | null;
  /** The last ten, newest first. */
  readonly past: readonly PastRun[];
}

/**
 * Everything the menus need of the saves: the run to continue, a new one, the
 * record, the codex's counts and the settings. It makes the worlds as well,
 * so that none is ever played that the record does not know of. `play` puts
 * one on the screen.
 */
export class Saves {
  private readonly content: string;
  private readonly keeper: RunKeeper;
  /** What the run being played started from. */
  private start: NewRun = { seed: 0 };
  /** The highest level won with the run's build when it began, or undefined for none. */
  private wonBefore: number | undefined;

  constructor(
    private readonly store: SaveStore,
    private readonly game: { readonly tuning: Tuning; readonly content: Content },
    /** Told of each world to play, and whether it was left in progress before. */
    private readonly play: (world: World, start: NewRun, resumed: boolean) => void,
  ) {
    this.content = fingerprint(textOf(game.content));
    this.keeper = new RunKeeper(store, this.content);
  }

  /** Whether the browser lets the game keep anything. When it does not, all else here still works, until the page closes. */
  get works(): boolean {
    return this.store.works;
  }

  /** The run that continueRun would take up, or null when there is none. */
  waiting(): WaitingRun | null {
    const saved = this.saved();
    if (!saved) return null;
    const { run, player } = saved.state;
    const { seed, sector, stats, level } = run;
    const { sectors } = this.game.content;
    const place = sectors[sector]?.name ?? '';
    const { steps, kills } = stats;
    return {
      seed,
      sector: sector + 1,
      sectors: sectors.length,
      place,
      steps,
      kills,
      level,
      build: player.build,
    };
  }

  /** Whether the run being played will still be there to take up if you leave it now. */
  isKept(): boolean {
    return this.keeper.keepsRun && this.saved() !== null;
  }

  /** Stops playing: what the last fight has done since the save goes with it. */
  leave(): void {
    this.keeper.leave();
  }

  /** Takes up the run left in progress. False when there is none, or it cannot be read, and then it is gone. */
  continueRun(): boolean {
    const saved = this.saved();
    if (!saved) return false;
    let world: World;
    try {
      world = resumeRun(this.game, saved.state);
    } catch (error) {
      console.warn('the saved run could not be taken up', error);
      this.store.save.run = null;
      return false;
    }
    const { run, startBuild: build } = saved.state;
    const { seed, level, buildId } = run;
    this.start = { seed, level, buildId, build, mode: 'run' };
    this.noteWon();
    this.keeper.resume(world, saved);
    this.play(world, this.start, true);
    return true;
  }

  /** Begins a new run, which takes the place of the one in progress. */
  newRun(start: NewRun): void {
    this.start = { mode: 'run', ...start };
    this.noteWon();
    const world = createWorld({ ...this.game, ...this.start });
    this.keeper.begin(world, world.run ? (start.keeping ?? 'run') : 'nothing');
    this.play(world, this.start, false);
  }

  /**
   * Begins again with the same build: on the same seed, or on another, which
   * is then a run like any other. The same seed again leaves a run that waits
   * alone, since it does not ask: only a link or another tab can have left one.
   */
  again(seed?: number): void {
    const { start } = this;
    if (seed !== undefined) {
      this.newRun({ ...start, seed, keeping: 'run' });
      return;
    }
    this.newRun(this.waiting() ? { ...start, keeping: 'codex' } : start);
    // Only this once: with none waiting, the next is kept as the first was.
    this.start = start;
  }

  /** Your runs so far. */
  totals(): Totals {
    const { runs, wins, best, past } = this.store.save;
    return { runs, wins, best, past };
  }

  /** The highest threat level won with each build, by its id. One not in it has not won. */
  won(): Readonly<Record<string, number>> {
    return this.store.save.won;
  }

  /** The threat level chosen last with each build, by its id. One not in it is at 0. */
  chosen(): Readonly<Record<string, number>> {
    return this.store.save.chose;
  }

  /** Remembers the level chosen for a build, at once. */
  choose(buildId: string, level: number): void {
    this.store.save.chose[buildId] = level;
    this.store.write();
  }

  /**
   * The threat level that winning the run being played has just opened for its
   * build, or null if it opens none: it was a level that was open already, or
   * the last, or the run counts for nothing in the record.
   */
  opened(): number | null {
    const { buildId, level = 0, keeping = 'run', mode } = this.start;
    if (buildId == null || keeping !== 'run' || mode === 'sandbox') return null;
    const next = level + 1;
    if (next > this.game.content.threats.length) return null;
    return this.wonBefore === undefined || level > this.wonBefore ? next : null;
  }

  /** How often you have fitted each part and destroyed each enemy, by id, up to this moment. */
  counts(): Counts {
    return this.keeper.counts();
  }

  /** The couplings you have found, and in how many runs you made each. */
  couplings(): Readonly<Record<string, number>> {
    return this.keeper.couplings();
  }

  /** The settings, read through their own schema. What it refuses, or was never saved, is as the schema has it from nothing. */
  settings<T>(schema: z.ZodType<T>): T {
    const kept = schema.safeParse(this.store.save.settings);
    return kept.success ? kept.data : schema.parse({});
  }

  /**
   * Keeps these settings, at once, and leaves the rest as they are kept: one
   * never touched goes on following its default. A fight under way is not
   * disturbed: what it has done so far is not written with them.
   */
  keepSettings(settings: Readonly<Record<string, unknown>>): void {
    this.store.save.settings = { ...this.store.save.settings, ...settings };
    this.store.write();
  }

  /** For the game: call after every step of the world. */
  step(): void {
    this.keeper.step();
  }

  /** For the game: call once a frame. */
  flush(): void {
    this.keeper.flush();
  }

  private noteWon(): void {
    const { buildId } = this.start;
    this.wonBefore = buildId == null ? undefined : this.store.save.won[buildId];
  }

  /** The run in progress, if it was played with this content, or with one a run can be brought up from. */
  private saved(): SavedRun | null {
    const { run } = this.store.save;
    if (!run || run.content === this.content) return run;
    if (!isOlder(run.content)) return null;
    try {
      return { ...run, state: broughtUp(run.state, this.game.content) };
    } catch {
      return null;
    }
  }
}

/**
 * All of the content as text, for its fingerprint. What parseContent made of
 * the files is left out: the files say all of it.
 */
export const textOf = (content: Content): string =>
  JSON.stringify(content, (key, value: unknown) => {
    // Both come from the rest.
    if (key === 'variants' || key === 'upgradesOf') return undefined;
    if (!(value instanceof Map)) return value;
    const defs = [...(value.values() as Iterable<{ id?: string; base?: string }>)];
    return defs.filter((def) => typeof def.id !== 'string' || !isMade({ ...def, id: def.id }));
  });
