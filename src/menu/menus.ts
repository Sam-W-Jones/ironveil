import type { StudioScreen } from '../game/pictures';
import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import { keyLayout } from '../input/layout';
import type { InputNames } from '../input/names';
import { DEFAULT_BUILD_ID } from '../sim/build';
import type { Saves } from '../save/saves';
import type { Build } from '../sim/build';
import { endRun } from '../sim/run';
import type { World } from '../sim/world';
import { howToPlay } from './howToPlayModel';
import { howToPlayScreen } from './howToPlayScreen';
import { MenuHost } from './menuHost';
import { newRunScreen } from './newRunScreen';
import { pauseScreen, titleScreen } from './screens';
import { settingsScreen, type SettingsAccess } from './settingsScreen';
import { levelsWon, startingBuilds } from './startingBuilds';
import { summaryModel } from './summaryModel';
import { summaryScreen } from './summaryScreen';
import { TitleStage } from './titleStage';

/** What the menus need of the game round them. */
export interface MenuGame {
  readonly content: Content;
  readonly saves: Saves;
  readonly settings: SettingsAccess;
  /** The numbers the game is running on now, which the How to play page quotes. */
  tuning(): Tuning;
  world(): World | undefined;
  /** Holds the world still while a menu is open. */
  hold(on: boolean): void;
  /** Gives the 3D canvas to a screen, or back to the game. */
  present(screen: StudioScreen | null): void;
  /** Opens the codex over the menu. */
  codex(): void;
  /** What the keys, or a controller's buttons, are called. */
  names(): InputNames;
  newSeed(): number;
  /** Whether nothing should move by itself: the system's reduced-motion setting. */
  still(): boolean;
  /** How long after the end of a run its summary comes, in milliseconds. */
  summaryMs(): number;
  /** How much larger the Text setting makes the words that come and go: 1, or about a third more. */
  textScale(): number;
  /** Plays the launch from the ship before the run, and calls `done` when it ends. False, with nothing done, where none is wanted. */
  launch(done: () => void): boolean;
}

/** Which screen leads where: the title, a new run, pause, the settings and the end of a run. */
export class Menus {
  private readonly host: MenuHost;
  private readonly stage: TitleStage;
  /** Whether the title is up, or a screen opened from it. */
  atTitle = false;
  /** The build the title's mech wears, or null for the one a run would go on with. */
  private look: string | null = null;
  /** The world whose end has been seen. */
  private ended: World | null = null;
  private timer = 0;

  constructor(
    root: HTMLElement,
    private readonly game: MenuGame,
  ) {
    this.host = new MenuHost(root, (top) => game.hold(top !== null));
    this.stage = new TitleStage(game.content, () => this.buildShown(), game.still);
  }

  /** The name of the screen on top, or null when none is open. */
  get open(): string | null {
    return this.host.top?.name ?? null;
  }

  title(): void {
    const { game } = this;
    const { saves } = game;
    window.clearTimeout(this.timer);
    this.look = null;
    saves.leave();
    if (!this.atTitle) {
      this.atTitle = true;
      game.present(this.stage);
    }
    this.host.clear(
      titleScreen(
        {
          // What cannot be read any more is gone, and the title no longer offers it.
          resume: () => (saves.continueRun() ? this.play() : this.title()),
          begin: () => this.newRun(),
          codex: game.codex,
          settings: () => this.settings(),
          how: () => this.how(),
        },
        () => ({
          ...saves.totals(),
          waiting: saves.waiting(),
          keeps: saves.works,
          levels: levelsWon(this.game.content, saves.won()),
        }),
      ),
    );
  }

  /** Has the menu on top say what is so now, after another tab has changed the record. */
  refresh(): void {
    this.host.refresh();
  }

  /** Gives the menu on top the focus again, once the codex over it has closed. */
  refocus(): void {
    this.host.refocus();
  }

  /** Opens the pause menu, unless the run is over and its summary on the way. */
  pause(): void {
    const world = this.game.world();
    if (this.host.top || !world || world.run?.ended) return;
    const { run } = world;
    this.host.open(
      pauseScreen(
        {
          resume: () => this.host.close(),
          settings: () => this.settings(),
          how: () => this.how(),
          codex: this.game.codex,
          leave: () => this.title(),
          end: () => {
            if (run) endRun(world, run, 'lost');
            this.game.saves.step();
            this.summary(world);
          },
        },
        this.game.names,
        () => this.game.saves.isKept(),
        () => run !== null,
        () => run?.level ?? 0,
      ),
    );
  }

  /** Call once a frame: a run that has ended shows its summary, after a moment to see how. */
  update(world: World): void {
    if (!world.run?.ended || this.ended === world) return;
    this.ended = world;
    // It waits, so that a key pressed in the fight does not send you past it.
    this.timer = window.setTimeout(() => this.summary(world), this.game.summaryMs());
  }

  private summary(world: World): void {
    window.clearTimeout(this.timer);
    this.ended = world;
    const model = summaryModel(world, this.game.saves.opened());
    if (!model) return;
    const { saves, newSeed } = this.game;
    this.host.clear(
      summaryScreen(
        model,
        {
          again: () => {
            // After a run from a link, the one you had left is still there: do not take its place unasked.
            if (saves.waiting()) {
              this.title();
              this.newRun();
              return;
            }
            saves.again(newSeed());
            this.play(true);
          },
          same: () => {
            saves.again();
            this.play(true);
          },
          title: () => this.title(),
        },
        this.game.textScale(),
      ),
    );
  }

  private newRun(): void {
    const { content, saves, newSeed } = this.game;
    this.host.open(
      newRunScreen(
        () =>
          startingBuilds(content, saves.counts().enemies, {
            won: saves.won(),
            chose: saves.chosen(),
          }),
        content.threats.map(({ text }) => text),
        () => saves.waiting() !== null,
        {
          look: (id) => (this.look = id),
          choose: (id, level) => saves.choose(id, level),
          begin: (id, seed, level) => {
            const build = { ...this.buildOf(id) };
            saves.newRun({ seed: seed ?? newSeed(), build, buildId: id, level });
            this.play(true);
          },
          close: () => {
            this.look = null;
            this.host.close();
          },
        },
      ),
    );
  }

  private how(): void {
    const { content, settings, tuning } = this.game;
    const page = () =>
      howToPlay(tuning(), settings.read().keys, content.sectors.length, keyLayout());
    this.host.open(howToPlayScreen(page, () => this.host.close()));
  }

  private settings(): void {
    this.host.open(settingsScreen(this.game.settings, () => this.host.close()));
  }

  /** Gives the page back to the game, after the launch from the ship if it is asked for and wanted. */
  private play(launching = false): void {
    if (launching && this.game.launch(() => this.play())) {
      // The title's picture is the launch's now: the page stays as it is until the launch hands over.
      this.host.clear();
      return;
    }
    if (this.atTitle) {
      this.atTitle = false;
      this.game.present(null);
      this.stage.clear();
    }
    this.host.clear();
  }

  private buildOf(id: string): Build {
    const { builds } = this.game.content;
    const def = builds.get(id) ?? builds.get(DEFAULT_BUILD_ID);
    // parseContent refuses content without it.
    if (!def) throw new Error(`no "${DEFAULT_BUILD_ID}" build`);
    return def.slots;
  }

  private buildShown(): Build {
    if (this.look !== null) return this.buildOf(this.look);
    return this.game.saves.waiting()?.build ?? this.buildOf(DEFAULT_BUILD_ID);
  }
}
