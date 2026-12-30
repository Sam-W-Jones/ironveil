import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import type { StudioScreen } from '../game/pictures';
import type { SoundBench } from '../game/synth';
import { wearOf } from '../stage/wear';
import type { Build } from '../sim/build';
import { drawLaunch, type Plan } from './draw';
import type { LaunchFacts } from './facts';
import { LaunchStage } from './launchStage';
import { LaunchMemory } from './memory';
import { Radio } from './radio';
import { schedule, type Slot } from './schedule';
import type { LaunchSet } from './schema';
import { Words } from './words';

/** What the launch needs of the game round it. */
export interface LaunchGame {
  readonly content: Content;
  readonly sets: readonly LaunchSet[];
  readonly memory: LaunchMemory;
  /** The page's layer that holds the menus, which the words go in, and the one that holds everything, for clicks. */
  readonly host: HTMLElement;
  readonly area: HTMLElement;
  tuning(): Tuning;
  /** Whether a cutscene is wanted at all: the setting, and ?scenes=0. */
  wanted(): boolean;
  /** How the last recorded run ended. */
  facts(): LaunchFacts;
  /** The mech the run begins with. */
  build(): Build;
  /** A seed for the draw: fixed in tests. */
  seed(): number;
  /** Gives the 3D canvas to a screen, or back to the game. */
  present(screen: StudioScreen | null): void;
  /** Holds the world still while the launch is up. */
  hold(on: boolean): void;
  /** Whether nothing should move by itself: the system's reduced-motion setting. */
  still(): boolean;
  /** What a sound of its own plays through, or null before the audio context runs. */
  bench(): SoundBench | null;
  /** Every controller. */
  pads(): readonly (Pick<Gamepad, 'buttons'> | null)[];
  /** The run is made: it is saved now, so that a reload in the middle takes it up. */
  keep(): void;
  /** Now, in milliseconds, from a clock that goes on while no frame is drawn. */
  now(): number;
  /** How long each frame counts for, in milliseconds, in place of the clock's: for the tests and the pictures. Null for the clock. */
  step(): number | null;
}

/** What a launch has done, for the browser tests. */
export interface LaunchReport {
  readonly set: string;
  readonly odd: boolean;
  readonly quirk: string | null;
  /** The line being shown, counted from 0, or -1. */
  readonly line: number;
  readonly lines: number;
  readonly elapsedMs: number;
  readonly shot: string;
}

/** Keys that are the browser's own, or only change what other keys mean. */
const SILENT_KEYS = new Set([
  'ShiftLeft',
  'ShiftRight',
  'ControlLeft',
  'ControlRight',
  'MetaLeft',
  'MetaRight',
  'AltLeft',
  'AltRight',
]);

/**
 * The launch from the ship: words and a picture before a new run, which any key,
 * button or click ends. It is a screen of its own over the studio, and it hands
 * over to the run by calling `done`. The world is made already and stands still
 * meanwhile, so what a press does here is never done in the run.
 */
export class Launch {
  private visit: {
    readonly plan: Plan;
    readonly stage: LaunchStage;
    readonly words: Words;
    readonly radio: Radio;
    readonly slots: readonly Slot[];
    readonly endMs: number;
    readonly screen: StudioScreen;
    readonly done: () => void;
    readonly held: boolean[];
    elapsed: number;
    last: number;
    line: number;
    fired: number;
  } | null = null;
  /** Keys that skipped it and are still down: the run must not see them either. */
  private readonly swallow = new Set<string>();
  private studio: Parameters<StudioScreen['draw']>[0] | null = null;

  constructor(private readonly game: LaunchGame) {
    const options = { capture: true };
    window.addEventListener('keydown', (event) => this.key(event), options);
    window.addEventListener('keyup', ({ code }) => this.swallow.delete(code), options);
    window.addEventListener('pointerdown', (event) => this.click(event), options);
  }

  /** Whether a launch is on the screen: the music stays low while it is. */
  get playing(): boolean {
    return this.visit !== null;
  }

  /**
   * Begins a launch, and gives back true, or does nothing and gives back false when no cutscene
   * is wanted. `done` is called once, when it ends or is skipped.
   */
  begin(done: () => void): boolean {
    const { game } = this;
    if (this.visit || !game.wanted()) return false;
    const time = game.tuning().launch;
    const { plan, memory } = drawLaunch(
      game.sets,
      game.facts(),
      game.memory.now,
      time,
      game.seed(),
    );
    game.memory.keep(memory);
    const { slots, end } = schedule(plan.lines, time);
    const stage = new LaunchStage(wearOf(game.build(), game.content), plan);
    const screen: StudioScreen = {
      name: 'launch',
      draw: (studio, width, height, tuning, dt) => {
        this.studio = studio;
        this.frame(stage, studio, width, height, tuning, dt);
      },
    };
    this.visit = {
      plan,
      stage,
      screen,
      words: new Words(game.host),
      radio: new Radio(game.bench, () => game.tuning().launch),
      slots,
      endMs: end + time.beatsMs,
      done,
      held: this.pressed(),
      elapsed: 0,
      last: game.now(),
      line: -1,
      fired: 0,
    };
    game.hold(true);
    game.present(screen);
    game.keep();
    return true;
  }

  report(): LaunchReport | null {
    const { visit } = this;
    if (!visit) return null;
    const { set, quirk } = visit.plan;
    return {
      set: set.id,
      odd: set.odd === true,
      quirk,
      line: visit.line,
      lines: visit.plan.lines.length,
      elapsedMs: visit.elapsed,
      shot: visit.stage.report.shot,
    };
  }

  /** Ends it at once, as a press does. */
  skip(): void {
    this.finish();
  }

  private frame(
    stage: LaunchStage,
    studio: Parameters<StudioScreen['draw']>[0],
    width: number,
    height: number,
    tuning: Tuning,
    dt: number,
  ): void {
    const { visit, game } = this;
    if (!visit) return;
    const time = tuning.launch;
    const now = game.now();
    // The clock of the words goes on in real time, but a window sent to the background does not skip them.
    visit.elapsed += game.step() ?? Math.min(now - visit.last, time.mostFrameMs);
    visit.last = now;
    if (this.padPressed(visit)) {
      this.finish();
      return;
    }
    const { elapsed, slots, plan, words, radio } = visit;
    const at = slots.findIndex(({ from, to }) => elapsed >= from && elapsed < to);
    if (at !== visit.line) {
      visit.line = at;
      words.show(plan.lines, at);
      if (at >= 0) radio.click();
      if (at === 0 && plan.quirk !== 'no-hiss') radio.hissOn();
      if (at < 0 && elapsed >= (slots.at(-1)?.to ?? 0)) radio.hushed();
    }
    const beatsMs = elapsed - (visit.endMs - time.beatsMs);
    this.cues(visit, beatsMs, time);
    words.fade(
      time.fadeOutMs > 0
        ? Math.max(0, (beatsMs - (time.beatsMs - time.fadeOutMs)) / time.fadeOutMs)
        : 0,
    );
    stage.draw(studio, width, height, tuning, {
      seconds: elapsed / 1000,
      beatsMs,
      dt,
      still: game.still(),
    });
    if (elapsed >= visit.endMs) this.finish();
  }

  /** The sounds of the beats, each once, as the picture reaches them. */
  private cues(visit: NonNullable<Launch['visit']>, beatsMs: number, time: Tuning['launch']): void {
    const marks = [time.clampLeftMs, time.clampRightMs, time.hatchAtMs, time.releaseAtMs];
    const reached = marks.filter((mark) => beatsMs >= mark).length;
    for (; visit.fired < reached; visit.fired++) {
      // A hatch that stood open has no sound to make.
      if (visit.fired === 2) {
        if (visit.plan.quirk !== 'hatch-open') visit.radio.hatch();
      } else visit.radio.clamp();
    }
  }

  private pressed(): boolean[] {
    return this.game.pads().flatMap((pad) => pad?.buttons.map(({ pressed }) => pressed) ?? []);
  }

  /** Whether a controller button has gone down since the last look. */
  private padPressed(visit: NonNullable<Launch['visit']>): boolean {
    const now = this.pressed();
    const fresh = now.some((down, i) => down && !visit.held[i]);
    visit.held.splice(0, Infinity, ...now);
    return fresh && this.armed(visit);
  }

  /** Whether a press may skip it yet. */
  private armed(visit: NonNullable<Launch['visit']>): boolean {
    return visit.elapsed >= this.game.tuning().launch.armMs;
  }

  private key(event: KeyboardEvent): void {
    const { visit } = this;
    const { code, target } = event;
    if (!visit) {
      // The key that skipped it is still down: its repeats are not for the run.
      if (this.swallow.has(code)) event.stopImmediatePropagation();
      return;
    }
    // The browser's own shortcuts, and keys typed into the debug panel, are not a press.
    const ours =
      target === document.body || (target instanceof Node && this.game.host.contains(target));
    if (!ours || event.ctrlKey || event.metaKey || event.altKey || SILENT_KEYS.has(code)) return;
    event.stopImmediatePropagation();
    // A key held down since before it came up repeats: that is not a new press.
    if (event.repeat || !this.armed(visit)) return;
    this.swallow.add(code);
    this.finish();
  }

  private click(event: PointerEvent): void {
    const { visit } = this;
    if (!visit || !(event.target instanceof Node) || !this.game.area.contains(event.target)) return;
    event.stopImmediatePropagation();
    // Cancelled, the mouse events that follow are not sent, so the run does not take them for a shot.
    event.preventDefault();
    if (this.armed(visit)) this.finish();
  }

  private finish(): void {
    const { visit, game } = this;
    if (!visit) return;
    this.visit = null;
    visit.radio.hushed();
    visit.words.dispose();
    if (this.studio) visit.stage.clear(this.studio);
    game.present(null);
    game.hold(false);
    visit.done();
  }
}
