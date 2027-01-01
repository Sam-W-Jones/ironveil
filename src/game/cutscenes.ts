import type { Tuning } from '../config/tuning';
import { firstLanding, scenesOf, sceneFor, type SceneBook } from '../data/sceneContent';
import type { SceneKind, SceneSound } from '../data/sceneSchemas';
import { ModelRandom } from '../models/random';
import type { World } from '../sim/world';
import { stanceOnLegs, type SceneWish } from '../stage/scenes/begin';
import type { SceneRun } from '../stage/scenes/sceneRun';
import { BossWatch, type BossNews } from './bossWatch';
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
  stage(): Pick<Pictures, 'beginScene' | 'endScene' | 'rehearse'> | null;
  heard(sound: SceneSound): void;
  /** Told as a scene's own blow lands, with how hard it is from 0 to 1, for whatever else is to be struck by it. */
  struck?(strength: number): void;
  /** Told as a scene is over, and whether a press ended it, for whatever sounds on from it. */
  ended?(skipped: boolean): void;
  /** Whether the launch is up, that a run's first landing goes straight on from. */
  launching(): boolean;
  /** Whether the launch has just been watched to its end, for the landing that goes straight on from it. Asked once for each run's first. */
  launched(): boolean;
  /** The landings shown lately, the last one last, and keeps a new list. */
  landings(): readonly string[];
  keepLandings(ids: string[]): void;
  /** The bosses whose entrance has been shown, and keeps a new list. */
  entrances(): readonly string[];
  keepEntrances(ids: string[]): void;
  /** A landing to show every time, by its id: for trying one out. */
  readonly always: string | null;
  /** Waits for a press of anything, or no longer. */
  listen(on: boolean): void;
  /** Shows what lies over the picture, or with null, nothing. */
  frame(run: SceneRun | null, hint: boolean): void;
}

/** What a scene is told to be, before the stage makes it. */
type Due = Pick<SceneWish, 'scene' | 'seed' | 'brief' | 'fell'>;

/** What the cutscenes are doing, for the browser tests. */
export interface CutsceneReport {
  /** The scene that plays, or null. */
  readonly playing: string | null;
  /** How far through it is, from 0 to 1. */
  readonly share: number;
  /** Whether it would take no notice of a press yet. */
  readonly deaf: boolean;
  readonly played: number;
  readonly skipped: number;
}

/**
 * Says when a cutscene plays, and plays it: a landing when you reach a
 * sector, and always the same one as a run begins, an entrance when a boss
 * comes, and an end when it is destroyed. The world stands still meanwhile, as under a menu, and any
 * press ends it. A run you take up again goes on where you left it.
 *
 * Another kind of scene is due where `due` is set. Call update before each
 * frame while the window is in front: a scene waits with the game.
 */
export class Cutscenes {
  private running: SceneRun | null = null;
  /** The room the world was last seen in. */
  private at: { world: World; sector: number; roomId: number } | null = null;
  private due: Due | null = null;
  /** The one the stage has gone through unseen. */
  private ready: Due | null = null;
  /** Whether the line about skipping is shown with the one that plays. */
  private hint = false;
  private kind: SceneKind = 'landing';
  private pressed = false;
  /** How long the one that plays has done so, in ms. */
  private since = 0;
  /** The boss whose entrance plays, or played last. */
  private boss: string | null = null;
  /** Whether an entrance has shown the name of the boss in this room. */
  private named = false;
  private readonly bosses = new BossWatch();
  private played = 0;
  private skipped = 0;

  constructor(private readonly game: CutsceneGame) {}

  /** Takes a world that was left before as it is: nothing plays for the room it is in. */
  resume(world: World): void {
    this.arrive(world);
    this.bosses.look(world);
    this.due = null;
    this.named = false;
  }

  /** A press ends the one that plays, and this gives back true, unless your hands may still be in the fight. */
  skip(): boolean {
    if (this.isDeaf) return false;
    this.pressed = true;
    return true;
  }

  /** Whether a press now may have been meant for the fight, as when a boss has just come or gone. */
  private get isDeaf(): boolean {
    return this.kind !== 'landing' && this.since <= this.game.tuning.scenes.deafMs;
  }

  /** Whether the boss has been named already, so that the HUD need not. */
  get hasNamed(): boolean {
    return this.named;
  }

  /** Whether one is about to begin: whatever waits for it to end need not be up for the frame before it. */
  get isDue(): boolean {
    return this.due !== null;
  }

  /** Whether the music is to wait: from when you come to a boss's room until its entrance is over. */
  isHushed(world: World | undefined): boolean {
    const { running, due, game } = this;
    if (running || due) return (due?.scene.kind ?? this.kind) === 'entrance' && game.wanted();
    const { run } = world ?? {};
    const coming = run?.phase === 'arriving' && run.map.rooms[run.roomId]?.kind === 'boss';
    return coming && !run.ended && game.wanted();
  }

  update(world: World | undefined, { ms, alpha, padPressed }: Beat): void {
    const { game } = this;
    const last = this.at;
    if (world && this.arrive(world)) {
      // The debug panel can leave the room in the middle of one.
      this.end(true);
      // Back in the room you landed in, you are on the floor already.
      const isNew = last?.world !== world || last.sector !== world.run?.sector;
      this.due = isNew ? this.landingIn(world, last?.world !== world) : null;
      this.named = false;
    }
    const news = world && this.bosses.look(world);
    if (news) this.due = this.sceneOf(world, news);
    const { running } = this;
    if (running) {
      // Only a very slow frame leaves the scene slow: any other passes the whole of its time.
      const passed = Math.min(ms, game.tuning.scenes.longestMs);
      this.since += passed;
      if (this.pressed || (padPressed && !this.isDeaf)) this.end(true);
      else {
        running.advance(passed / 1000);
        if (this.kind === 'entrance' && running.caption !== null) this.meet();
        if (running.done) this.end(false);
        else game.frame(running, this.hint);
      }
      this.pressed = false;
      if (this.running) return;
    }
    const { due } = this;
    if (!world || !due) return;
    // One that is due while a menu is open waits for it. Under the launch, it is made ready.
    if (game.held()) {
      this.rehearse(due);
      return;
    }
    this.due = null;
    if (game.wanted()) this.begin(world, alpha, due);
  }

  /** Has the stage go through a run's first landing before it is seen, once: the launch, if it is that, goes straight on into it. */
  private rehearse(due: Due): void {
    const { game } = this;
    if (this.ready === due || !due.scene.first || !game.launching()) return;
    this.ready = due;
    game.stage()?.rehearse({ ...due, book: game.book, still: game.still(), joins: true });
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

  /** What plays as a boss comes, or is destroyed: the short of it, if you have seen it come before. */
  private sceneOf({ run, tick }: World, { kind, boss, bodies }: BossNews): Due | null {
    const { game } = this;
    const scene = sceneFor(game.book, kind, boss);
    if (!scene) return null;
    const random = new ModelRandom(((run?.seed ?? 0) + hash(scene.id) + tick) % 0x7fffffff);
    return {
      scene,
      seed: Math.floor(random.next() * 0x7fffffff),
      brief: kind === 'entrance' && game.entrances().includes(boss),
      fell: bodies,
    };
  }

  /** The landing that plays in the room you have just come to, if you have come to a sector: with `begins`, a run's first. */
  private landingIn(world: World, begins: boolean): Due | null {
    const { run } = world;
    if (run?.map.rooms[run.roomId]?.kind !== 'start') return null;
    const { game } = this;
    const seen = game.landings();
    // The same run looks different the next time, as what was shown lately has changed.
    const random = new ModelRandom((run.seed + run.sector * 977 + hash(seen.join())) % 0x7fffffff);
    random.next();
    const always = game.book.scenes.get(game.always ?? '');
    const first = begins ? firstLanding(game.book) : null;
    const scene =
      always ??
      first ??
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
    this.since = 0;
    this.kind = due.scene.kind;
    game.hold(true);
    game.listen(true);
    this.running = stage.beginScene(world, alpha, {
      ...due,
      book: game.book,
      still: game.still(),
      // The launch may still have been going when the landing came due.
      joins: due.scene.first && game.launched(),
      heard: (sound) => game.heard(sound),
      struck: (strength) => game.struck?.(strength),
    });
    const { id, kind, boss } = due.scene;
    this.boss = boss ?? null;
    this.hint = game.landings().length + game.entrances().length === 0;
    if (kind === 'landing') game.keepLandings(shownAfter(game.landings(), id));
    game.frame(this.running, this.hint);
  }

  /** The boss's name is up: only now have you met it, and see the short of its entrance the next time. */
  private meet(): void {
    const { game, boss } = this;
    this.named = true;
    const known = game.entrances();
    if (boss && !known.includes(boss)) game.keepEntrances([...known, boss]);
  }

  private end(skipped: boolean): void {
    const { game, running } = this;
    if (!running) return;
    this.running = null;
    this.played += 1;
    if (skipped) this.skipped += 1;
    game.stage()?.endScene(running, skipped);
    game.ended?.(skipped);
    game.frame(null, false);
    game.listen(false);
    game.hold(false);
  }

  report(): CutsceneReport {
    const { running, played, skipped } = this;
    const deaf = running !== null && this.isDeaf;
    return { playing: running?.id ?? null, share: running?.share ?? 0, deaf, played, skipped };
  }
}

function hash(text: string): number {
  let sum = 17;
  for (let i = 0; i < text.length; i++) sum = (sum * 31 + text.charCodeAt(i)) % 1_000_003;
  return sum;
}
