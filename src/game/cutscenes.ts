import type { Tuning } from '../config/tuning';
import { scenesOf, type SceneBook } from '../data/sceneContent';
import type { SceneSound } from '../data/sceneSchemas';
import { ModelRandom } from '../models/random';
import type { World } from '../sim/world';
import { stanceOnLegs, type SceneWish } from '../stage/scenes/begin';
import type { SceneRun } from '../stage/scenes/sceneRun';
import { drawLanding, shownAfter } from './landings';
import type { Pictures } from './pictures';

/** What a frame begins with. */
export interface Beat {
  /** Since the last frame, in ms. */
  readonly ms: number;
  /** How far the present is between the world's last two steps. */
  readonly alpha: number;
  /** Whether a button of a controller has just gone down. */
  readonly padPressed: boolean;
}

/** What the cutscenes need of the game around them. */
export interface CutsceneGame {
  readonly book: SceneBook;
  readonly tuning: Tuning;
  /** Whether any may play: the setting, and the address. */
  wanted(): boolean;
  /** Whether you asked for less movement. */
  still(): boolean;
  /** Whether a menu, or another screen over the game, holds the world. */
  held(): boolean;
  /** Holds the world still, or lets it go. */
  hold(on: boolean): void;
  /** The stage they play on, once there is one. */
  stage(): Pick<Pictures, 'beginScene' | 'endScene'> | null;
  heard(sound: SceneSound): void;
  /** The landings shown lately, the last one last, and keeps a new list. */
  landings(): readonly string[];
  keepLandings(ids: string[]): void;
  /** A landing to show every time, by its id: for trying one out. */
  readonly always: string | null;
  /** Waits for a press of anything, or no longer. */
  listen(on: boolean): void;
  /** Shows what lies over the picture, or with null, nothing. */
  frame(run: SceneRun | null, hint: boolean): void;
}

/** What a scene is told to be, before the stage makes it. */
type Due = Pick<SceneWish, 'scene' | 'seed' | 'brief'>;

/** What the cutscenes are doing, for the browser tests. */
export interface CutsceneReport {
  /** The scene that plays, or null. */
  readonly playing: string | null;
  /** How far through it is, from 0 to 1. */
  readonly share: number;
  readonly played: number;
  readonly skipped: number;
}

/**
 * Says when a cutscene plays, and plays it: a landing when you reach a
 * sector, the first included. The world stands still meanwhile, as under a
 * menu, and any press ends it. A run you take up again goes on where you left
 * it.
 *
 * Another kind of scene is due where `dueIn` says so. Call update before
 * each frame while the window is in front: a scene waits with the game.
 */
export class Cutscenes {
  private running: SceneRun | null = null;
  /** The room the world was last seen in. */
  private at: { world: World; sector: number; roomId: number } | null = null;
  private due: Due | null = null;
  /** Whether the line about skipping is shown with the one that plays. */
  private hint = false;
  private pressed = false;
  private played = 0;
  private skipped = 0;

  constructor(private readonly game: CutsceneGame) {}

  /** Takes a world that was left before as it is: nothing plays for the room it is in. */
  resume(world: World): void {
    this.arrive(world);
    this.due = null;
  }

  /** A press ends the one that plays. */
  skip(): void {
    this.pressed = true;
  }

  update(world: World | undefined, { ms, alpha, padPressed }: Beat): void {
    const { game } = this;
    if (world && this.arrive(world)) {
      // The debug panel can leave the room in the middle of one.
      this.end(true);
      this.due = this.dueIn(world);
    }
    const { running } = this;
    if (running) {
      if (this.pressed || padPressed) this.end(true);
      else {
        // A slow frame leaves the scene slow, rather than jump over a landing.
        running.advance(Math.min(ms, game.tuning.scenes.longestMs) / 1000);
        if (running.done) this.end(false);
        else game.frame(running, this.hint);
      }
      this.pressed = false;
      if (this.running) return;
    }
    // One that is due while a menu is open waits for it.
    if (!world || !this.due || game.held()) return;
    const { due } = this;
    this.due = null;
    if (game.wanted()) this.begin(world, alpha, due);
  }

  /** Whether the world is in another room than it was, or is another world. */
  private arrive(world: World): boolean {
    const { at } = this;
    const { run } = world;
    if (!run) return false;
    const { sector, roomId } = run;
    if (at?.world === world && at.sector === sector && at.roomId === roomId) return false;
    this.at = { world, sector, roomId };
    return true;
  }

  /** What plays in the room you have just come to. */
  private dueIn(world: World): Due | null {
    const { run } = world;
    if (run?.map.rooms[run.roomId]?.kind !== 'start') return null;
    const { game } = this;
    const seen = game.landings();
    // The same run looks different the next time, as what was shown lately has changed.
    const random = new ModelRandom((run.seed + run.sector * 977 + hash(seen.join())) % 0x7fffffff);
    random.next();
    const scene =
      game.book.scenes.get(game.always ?? '') ??
      drawLanding(
        scenesOf(game.book, 'landing'),
        seen,
        stanceOnLegs(world.player.build, world.content),
        game.tuning.scenes.keptOut,
        () => random.next(),
      );
    return scene && { scene, seed: Math.floor(random.next() * 0x7fffffff) };
  }

  private begin(world: World, alpha: number, due: Due): void {
    const { game } = this;
    const stage = game.stage();
    if (!stage) return;
    this.pressed = false;
    game.hold(true);
    game.listen(true);
    this.running = stage.beginScene(world, alpha, {
      ...due,
      book: game.book,
      still: game.still(),
      heard: (sound) => game.heard(sound),
    });
    this.hint = game.landings().length === 0;
    if (due.scene.kind === 'landing') game.keepLandings(shownAfter(game.landings(), due.scene.id));
    game.frame(this.running, this.hint);
  }

  private end(skipped: boolean): void {
    const { game, running } = this;
    if (!running) return;
    this.running = null;
    this.played += 1;
    if (skipped) this.skipped += 1;
    game.stage()?.endScene(running, skipped);
    game.frame(null, false);
    game.listen(false);
    game.hold(false);
  }

  report(): CutsceneReport {
    const { running, played, skipped } = this;
    return { playing: running?.id ?? null, share: running?.share ?? 0, played, skipped };
  }
}

function hash(text: string): number {
  let sum = 17;
  for (let i = 0; i < text.length; i++) sum = (sum * 31 + text.charCodeAt(i)) % 1_000_003;
  return sum;
}
