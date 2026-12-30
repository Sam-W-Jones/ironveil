import { bayModel } from '../bay/bayInfo';
import { BayStage } from '../bay/bayStage';
import { BayView } from '../bay/bayView';
import { ease, openShare } from '../bay/motion';
import type { Tuning } from '../config/tuning';
import type { Arena } from '../sim/arena';
import { darkness } from '../sim/runState';
import type { World } from '../sim/world';
import type { Burst } from '../stage/effects';
import { FightStage, type FightReport } from '../stage/fightStage';
import { Picture, type Frame } from '../stage/picture';
import { guessQuality, QualityGuard, type QualityLevel } from '../stage/quality';
import type { StageView } from '../stage/space';
import type { RefitKeys } from './controls';

/** The page's layers, from the bottom: the 3D canvas, Phaser's canvas and the refit bay's words. */
export interface Layers {
  /** Holds the others, and is as large as the game may be. */
  readonly screen: HTMLElement;
  readonly stage: HTMLElement;
  readonly game: HTMLElement;
  readonly bay: HTMLElement;
}

/** What the picture is doing, for the debug panel and the browser tests. */
export interface PictureReport {
  readonly quality: QualityLevel;
  readonly driver: string;
  /** What the last frame drew. */
  readonly calls: number;
  readonly triangles: number;
  /** Which picture it was. */
  readonly showing: 'fight' | 'bay';
  /** What the fight showed when it was last drawn. */
  readonly fight: FightReport;
}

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
  private readonly bay: BayStage;
  private readonly words: BayView;
  private readonly guard = new QualityGuard();
  private showing: 'fight' | 'bay' = 'fight';
  /** Set when the stage must be built again: a new room, a changed look or a new quality. */
  private stale = true;
  private bayOpen = false;
  /** The room the stage was built for. */
  private arena: Arena | null = null;

  /** `level` fixes the quality. Without it, it is guessed and may step down. */
  constructor(
    private readonly layers: Layers,
    private readonly tuning: Tuning,
    private readonly level: QualityLevel | null,
    ask: (keys: Partial<RefitKeys>) => void,
  ) {
    this.picture = new Picture(layers.stage, level ?? 'medium');
    if (!level) this.picture.setLevel(guessQuality(this.picture.driver));
    this.fight = new FightStage(this.picture, tuning);
    this.bay = new BayStage(this.picture);
    this.words = new BayView(layers.bay, ask, () => (tuning.refit.dragDeg * Math.PI) / 180);
    this.picture.onRestored = () => {
      this.fight.restore();
      this.bay.restore();
      this.stale = true;
    };
  }

  /** The most of its own pixels Phaser's canvas should hold for each of the view's. */
  get overlayScale(): number {
    return this.picture.level.overlayScale;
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
    if (this.level) return false;
    // The bay takes time of its own. So do the shapes built as the game starts,
    // though never enough to be why a frame is as slow as this.
    if (this.showing === 'bay' || (this.fight.preparing && frameMs < TWO_BEATS_MS)) {
      this.guard.restart();
      return false;
    }
    const next = this.guard.next(this.picture.level.level, frameMs);
    if (!next) return false;
    this.picture.setLevel(next);
    this.stale = true;
    return true;
  }

  /** How far the camera has moved in on the mech, on the way to the bay: 1 in play. */
  zoomOf(world: World, alpha: number): number {
    const { refit } = this.tuning;
    const open = world.refit ? ease(openShare(world.refit, refit, alpha)) : 0;
    return 1 + (refit.zoom - 1) * Math.min(1, open * 2);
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
    const { refit, run } = world;
    const share = refit ? openShare(refit, this.tuning.refit, now) : 0;
    this.showing = share > 0.5 ? 'bay' : 'fight';
    const bright = ease(Math.abs(2 * share - 1));
    const dark = run ? darkness(run, this.tuning.run, now) : 0;
    fade(this.layers.stage, bright * (1 - dark));
    fade(this.layers.game, share < 0.5 ? bright : 0);
    // A door led to another room, or the world is a new one.
    if (this.stale || this.arena !== world.arena) {
      this.fight.build(world);
      this.arena = world.arena;
      this.stale = false;
      // The room takes a moment to build, which says nothing of how fast frames are drawn.
      this.guard.restart();
    }
    if (this.showing === 'bay') this.drawBay(world, bright, frameMs / 1000);
    else this.drawFight(world, alpha, view, canvas);
  }

  private drawFight(world: World, alpha: number, view: StageView, canvas: HTMLElement): void {
    this.words.hide();
    this.bayOpen = false;
    this.picture.fit(frameOf(canvas, this.layers.screen));
    this.fight.draw(world, alpha, view);
  }

  private drawBay(world: World, share: number, dt: number): void {
    const model = bayModel(world, world.content);
    if (!model) return;
    if (!this.bayOpen) {
      this.words.resetTurn();
      this.bay.open();
      this.bayOpen = true;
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
    this.picture.dispose();
  }
}

/** Where `canvas` lies in `screen`. */
function frameOf(canvas: HTMLElement, screen: HTMLElement): Frame {
  const at = canvas.getBoundingClientRect();
  const from = screen.getBoundingClientRect();
  return {
    left: at.left - from.left,
    top: at.top - from.top,
    width: at.width,
    height: at.height,
  };
}

/** Writes an opacity to the page only when it changes, since each write costs a restyle. */
function fade(layer: HTMLElement, opacity: number): void {
  const text = opacity >= 1 ? '' : opacity.toFixed(3);
  if (layer.style.opacity !== text) layer.style.opacity = text;
}
