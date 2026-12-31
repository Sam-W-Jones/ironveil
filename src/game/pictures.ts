import { bayModel } from '../bay/bayInfo';
import { BayStage } from '../bay/bayStage';
import type { CloseUpReport } from '../bay/closeUp';
import { BayView } from '../bay/bayView';
import { ease, openShare } from '../bay/motion';
import { Studio } from '../bay/studio';
import type { Tuning } from '../config/tuning';
import type { InputNames } from '../input/names';
import type { RefitKeys } from '../input/refitKeys';
import type { Arena } from '../sim/arena';
import { darkness, type Transition } from '../sim/runState';
import type { World } from '../sim/world';
import type { Burst } from '../stage/effects';
import { FightStage, type FightReport } from '../stage/fightStage';
import { SILENCE, type MechNoise } from '../stage/mechNoise';
import { Picture } from '../stage/picture';
import { guessQuality, QualityGuard, type QualityLevel } from '../stage/quality';
import { beginScene, type SceneWish } from '../stage/scenes/begin';
import type { SceneRun } from '../stage/scenes/sceneRun';
import type { StageView } from '../stage/space';
import { fade, frameOf, type Layers } from './pageLayers';

/** What the 3D canvas shows: the game's own two pictures, or a screen's. */
export type Showing = 'fight' | 'bay' | StudioScreen['name'];

/**
 * A screen over the game that has something of its own standing in the
 * studio, in place of the game's picture: see Pictures.show.
 */
export interface StudioScreen {
  readonly name: 'codex' | 'title' | 'launch';
  /** Draws a frame, `dt` seconds after the last, for a page of this size. */
  draw(studio: Studio, width: number, height: number, tuning: Tuning, dt: number): void;
}

/** What the picture is doing, for the debug panel and the browser tests. */
export interface PictureReport {
  readonly quality: QualityLevel;
  readonly driver: string;
  /** What the last frame drew. */
  readonly calls: number;
  readonly triangles: number;
  /** Which picture it was. */
  readonly showing: Showing;
  /** What the fight showed when it was last drawn. */
  readonly fight: FightReport;
  /** Where the refit bay's close-up of a part is on its page, in pixels from the page's corner, or null. */
  readonly closeUp: CloseUpReport | null;
}

/** How many moments of a cutscene are gone through unseen, evenly spread over it, after its first. */
const REHEARSED = 3;

/** A little more than two frames of a 60 Hz screen, in milliseconds. */
const TWO_BEATS_MS = 36;

/**
 * Everything drawn in 3D, and the bay's words over it. Opening the bay fades
 * the fight to black, and the bay comes up out of it; closing goes the same
 * way back. One 3D canvas draws both, so only one of them is ever drawn.
 */
export class Pictures {
  private readonly picture: Picture;
  private readonly fight: FightStage;
  private readonly studio: Studio;
  private readonly bay: BayStage;
  private readonly words: BayView;
  private guard = new QualityGuard();
  private showing: Showing = 'fight';
  /** The screen that has the canvas, or null while the game does. */
  private screen: StudioScreen | null = null;
  /** How long ago the canvas changed hands, in milliseconds. */
  private sinceChange = Infinity;
  /** Whether the quality has been chosen since the last frame. */
  private chosen = false;
  /** Set when the stage must be built again: a new room, a changed look or a new quality. */
  private stale = true;
  private bayOpen = false;
  /** The walls of the room the stage was built for: a crate that breaks leaves them, a new room does not. */
  private walls: Arena['walls'] | null = null;
  /** The cutscene that plays, or null. */
  private scripted: SceneRun | null = null;
  /** The way into this room, when a cutscene showed it in place of the dark. */
  private covered: Transition | null = null;
  /** A cutscene still to be gone through unseen, under the screen that has the canvas. */
  private unseen: SceneWish | null = null;
  /** One that has been: what it is made of is kept on the graphics card until the same one has been seen. */
  private went: SceneRun | null = null;

  /** `level` fixes the quality. Without it, it is guessed and may step down. */
  constructor(
    private readonly layers: Layers,
    private readonly tuning: Tuning,
    private level: QualityLevel | null,
    ask: (keys: Partial<RefitKeys>) => void,
    /** What the keys or buttons in use are called. */
    names: () => InputNames,
  ) {
    this.picture = new Picture(layers.stage, level ?? 'medium');
    if (!level) this.picture.setLevel(guessQuality(this.picture.driver));
    this.fight = new FightStage(this.picture, tuning);
    this.studio = new Studio(this.picture);
    this.bay = new BayStage(this.studio);
    const dragTurn = (): number => (tuning.refit.dragDeg * Math.PI) / 180;
    this.words = new BayView(layers.bay, ask, dragTurn, names);
    this.picture.onRestored = () => {
      this.fight.restore();
      this.studio.restore();
      this.stale = true;
    };
  }

  /** The most of its own pixels Phaser's canvas should hold for each of the view's. */
  get overlayScale(): number {
    return this.picture.level.overlayScale;
  }

  /** Fixes the quality from now on, or with null, guesses it again and lets it step down. */
  choose(level: QualityLevel | null): void {
    this.level = level;
    this.guard = new QualityGuard();
    this.picture.setLevel(level ?? guessQuality(this.picture.driver));
    this.stale = true;
    this.chosen = true;
  }

  /** Builds the room again before the next frame. */
  rebuild(): void {
    this.stale = true;
  }

  /**
   * Takes how long the last frame took, and changes the quality when frames
   * run late. Call it before the view is aimed, since the overlay's scale may
   * change with it. Returns whether it did.
   */
  pace(frameMs: number): boolean {
    if (this.chosen) {
      this.chosen = false;
      return true;
    }
    if (this.level) return false;
    // The studio takes time of its own. So do the shapes built as the game starts,
    // though never enough to be why a frame is as slow as this.
    // So does a cutscene, which shows the mechs close up.
    if (
      this.scripted ||
      this.showing !== 'fight' ||
      (this.fight.preparing && frameMs < TWO_BEATS_MS)
    ) {
      this.guard.restart();
      return false;
    }
    const next = this.guard.next(this.picture.level.level, frameMs);
    if (!next) return false;
    this.picture.setLevel(next);
    this.stale = true;
    return true;
  }

  /**
   * Gives the canvas to `screen`, which comes up out of the dark, or with null
   * back to the game. With `cut` there is no dark between: what comes is there
   * at once. Returns the screen that had it, so that one opened over another
   * can hand it back.
   */
  show(screen: StudioScreen | null, cut = false): StudioScreen | null {
    const before = this.screen;
    if (screen === before) return before;
    this.screen = screen;
    this.sinceChange = cut ? Infinity : 0;
    // What is behind the codex goes on as it was. After any other, a run begins or is taken up again.
    if (screen && screen.name !== 'codex') this.fight.settle();
    return before;
  }

  /** How far the camera has moved in on the mech, on the way to the bay: 1 in play. */
  zoomOf(world: World, alpha: number): number {
    const { refit } = this.tuning;
    const open = world.refit ? ease(openShare(world.refit, refit, alpha)) : 0;
    return 1 + (refit.zoom - 1) * Math.min(1, open * 2);
  }

  /** Draws a frame with no world to show, as before the first run: the screen that has the canvas, or the dark. */
  drawAlone(frameMs: number): void {
    if (this.drawScreen(frameMs)) return;
    fade(this.layers.stage, 0);
    fade(this.layers.game, 0);
  }

  /**
   * Draws the world, `frameMs` after the last time. `alpha` places the
   * fight between its last two steps, and `now` is the same for the bay,
   * which moves on while the fight stands still. `canvas` is Phaser's, which
   * the fight must lie exactly under.
   */
  draw(
    world: World,
    alpha: number,
    now: number,
    view: StageView,
    canvas: HTMLElement,
    frameMs: number,
  ): void {
    if (this.screen && this.unseen) this.goThrough(world, alpha, view, canvas, this.unseen);
    if (this.drawScreen(frameMs)) {
      // While you read, it gets on with the shapes the fights will need.
      this.fight.prepare(world);
      return;
    }
    const up = this.upShare();
    const { refit } = world;
    const share = refit ? openShare(refit, this.tuning.refit, now) : 0;
    this.showing = share > 0.5 ? 'bay' : 'fight';
    const bright = ease(Math.abs(2 * share - 1));
    const { scripted } = this;
    fade(this.layers.stage, up * bright * (scripted?.light ?? 1 - this.darkOf(world, now)));
    // The bullets and the HUD come back as the camera does.
    const back = scripted?.back ?? 1;
    fade(this.layers.game, share < 0.5 ? up * bright * back : 0);
    this.ready(world);
    if (this.showing === 'bay') this.drawBay(world, bright, frameMs / 1000);
    else this.drawFight(world, alpha, view, canvas);
  }

  /** How dark the view is between two rooms. A cutscene shows the way in itself. */
  darkOf({ run }: World, now: number): number {
    const { covered } = this;
    if (!run || (covered && covered === run.transition)) return 0;
    return darkness(run, this.tuning.run, now);
  }

  /** Puts a cutscene on the stage in place of play. Whoever began it moves it on. */
  beginScene(world: World, alpha: number, wish: SceneWish): SceneRun {
    this.ready(world);
    const { fight } = this;
    this.scripted = beginScene(world, alpha, fight.space, fight.dust, wish);
    this.covered = world.run?.transition ?? null;
    fight.hold(this.scripted);
    return this.scripted;
  }

  /**
   * Has the room and a cutscene in it ready for when the screen that has the
   * canvas gives it back: nothing is left to build then, or to wait for.
   */
  rehearse(wish: SceneWish): void {
    if (this.screen) this.unseen = wish;
  }

  /** Goes through a cutscene before the screen's own next picture is drawn, so that no one sees it. */
  private goThrough(
    world: World,
    alpha: number,
    view: StageView,
    canvas: HTMLElement,
    wish: SceneWish,
  ): void {
    this.unseen = null;
    this.picture.fit(frameOf(canvas, this.layers.screen));
    this.ready(world);
    const { fight } = this;
    const run = beginScene(world, alpha, fight.space, fight.dust, wish);
    fight.hold(run);
    const step = (run.seconds * (1 - run.share)) / REHEARSED;
    for (let i = 0; i <= REHEARSED; i++, run.advance(step)) fight.draw(world, alpha, view, run);
    run.root.removeFromParent();
    fight.release(true, 1);
    fight.wipe();
    this.went?.dispose();
    this.went = run;
  }

  /** Goes back to play. */
  endScene(run: SceneRun, skipped: boolean): void {
    run.dispose();
    this.went?.dispose();
    this.scripted = this.went = null;
    this.fight.release(skipped, this.tuning.sceneDust.hurry);
    this.guard.restart();
  }

  /** Builds the room if a door led to another, or the world is a new one. */
  private ready(world: World): void {
    if (!this.stale && this.walls === world.arena.walls) return;
    this.fight.build(world);
    this.walls = world.arena.walls;
    this.stale = false;
    // The room takes a moment to build, which says nothing of how fast frames are drawn.
    this.guard.restart();
  }

  /** How far the picture has come up since the canvas changed hands, from 0 to 1. */
  private upShare(): number {
    const { fadeMs } = this.tuning.codex;
    return this.sinceChange < fadeMs ? ease(this.sinceChange / fadeMs) : 1;
  }

  /** Draws the screen that has the canvas. Returns whether there is one. */
  private drawScreen(frameMs: number): boolean {
    this.sinceChange += frameMs;
    const { screen } = this;
    if (!screen) return false;
    this.showing = screen.name;
    this.words.hide();
    this.bayOpen = false;
    fade(this.layers.stage, this.upShare());
    fade(this.layers.game, 0);
    const { clientWidth: width, clientHeight: height } = this.layers.screen;
    this.picture.fit({ left: 0, top: 0, width, height });
    if (width > 0 && height > 0) {
      screen.draw(this.studio, width, height, this.tuning, Math.min(0.1, frameMs / 1000));
    }
    return true;
  }

  private drawFight(world: World, alpha: number, view: StageView, canvas: HTMLElement): void {
    this.words.hide();
    this.bayOpen = false;
    this.picture.fit(frameOf(canvas, this.layers.screen));
    this.fight.draw(world, alpha, view, this.scripted);
  }

  private drawBay(world: World, share: number, dt: number): void {
    const model = bayModel(world, world.content);
    if (!model) return;
    if (!this.bayOpen) {
      this.words.resetTurn();
      this.bay.open();
      this.bayOpen = true;
      this.fight.settle();
    }
    this.words.show(model, share);
    const { clientWidth: width, clientHeight: height } = this.layers.screen;
    this.picture.fit({ left: 0, top: 0, width, height });
    if (width <= 0 || height <= 0) return;
    const { shown, selected: slot } = model;
    this.bay.draw(
      {
        world,
        slot,
        partId: shown?.partId ?? null,
        offline: shown?.offline ?? false,
        mechBox: this.words.mechBox(),
        partBox: this.words.partBox(),
        width,
        height,
        turn: this.words.turn,
      },
      this.tuning,
      Math.min(0.1, dt),
    );
  }

  /** What can be heard of your mech's legs: nothing while something else has the canvas. */
  noise(): MechNoise {
    return this.showing === 'fight' ? this.fight.noise() : SILENCE;
  }

  /** The deaths now showing. */
  bursts(): readonly Burst[] {
    return this.fight.bursts();
  }

  report(): PictureReport {
    const { level, driver } = this.picture;
    return {
      quality: level.level,
      driver,
      ...this.picture.cost(),
      showing: this.showing,
      fight: this.fight.report(),
      closeUp: this.showing === 'bay' ? this.bay.partBounds() : null,
    };
  }

  /** Forgets how frames have run: after a pause, or a change of what is drawn. */
  forgetFrames(): void {
    this.guard.restart();
  }

  dispose(): void {
    this.words.destroy();
    this.fight.dispose();
    this.bay.dispose();
    this.studio.dispose();
    this.picture.dispose();
  }
}
