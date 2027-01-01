import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import type { StudioScreen } from '../game/pictures';
import type { SoundBench } from '../game/synth';
import { maySkip, WindowReturn } from '../input/skipping';
import { wearOf } from '../stage/wear';
import type { Build } from '../sim/build';
import { span } from './curve';
import { drawLaunch, type Plan } from './draw';
import type { LaunchFacts } from './facts';
import { LaunchAudio } from './launchAudio';
import { LaunchStage } from './launchStage';
import { LaunchMemory } from './memory';
import { Radio } from './radio';
import { schedule, type Slot } from './schedule';
import type { LaunchSet } from './schema';
import { cuesOf, type Cues } from './timeline';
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
  /** Gives the 3D canvas to a screen, or back to the game, which comes up out of the dark or, with `cut`, is there at once. */
  present(screen: StudioScreen | null, cut?: boolean): void;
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
    readonly audio: LaunchAudio;
    readonly slots: readonly Slot[];
    readonly cues: Cues;
    readonly screen: StudioScreen;
    readonly done: () => void;
    readonly held: boolean[];
    elapsed: number;
    /** When the last frame was, or null before the first: building the picture takes a while, which is not the launch's. */
    last: number | null;
    /** Whether the window has been in the background since then: that while is not the launch's either. */
    away: boolean;
    line: number;
  } | null = null;
  /** The sound of one that was watched to its end: it goes on into the landing, whose blow it waits for. */
  private after: LaunchAudio | null = null;
  /** Whether the last one was watched to its end, until that is asked. */
  private watched = false;
  /** Keys that skipped it and are still down: the run must not see them either. */
  private readonly swallow = new Set<string>();
  private studio: Parameters<StudioScreen['draw']>[0] | null = null;
  private readonly back = new WindowReturn();

  constructor(private readonly game: LaunchGame) {
    const options = { capture: true };
    window.addEventListener('keydown', (event) => this.key(event), options);
    window.addEventListener('keyup', ({ code }) => this.swallow.delete(code), options);
    // A key let go while the window is in the background never reports it. Captured, it would hear of buttons too.
    window.addEventListener('blur', () => this.swallow.clear());
    window.addEventListener('pointerdown', (event) => this.click(event), options);
    document.addEventListener('visibilitychange', () => {
      if (this.visit && document.hidden) this.visit.away = true;
    });
  }

  /** Whether a launch is on the screen. */
  get playing(): boolean {
    return this.visit !== null;
  }

  /** Whether the game's own music is to wait: while a launch is on the screen, and until its last stroke has had its time. */
  get hasSound(): boolean {
    return this.visit !== null || (this.after?.holds ?? false);
  }

  /** The landing has struck the floor, `strength` hard from 0 to 1: so does what is left of the launch's sound. */
  struck(strength: number): void {
    this.after?.strike(strength);
  }

  /** The landing is over. Cut short, it takes what is left of the launch's sound with it. */
  landed(skipped: boolean): void {
    if (skipped) this.after?.stop();
    this.after = null;
  }

  /** Whether one has just been watched to its end, for whatever goes straight on from it: true once for each. */
  takeWatched(): boolean {
    const { watched } = this;
    this.watched = false;
    return watched;
  }

  /**
   * Begins a launch, and gives back true, or does nothing and gives back false when no cutscene
   * is wanted. `done` is called once, when it ends or is skipped.
   */
  begin(done: () => void): boolean {
    const { game } = this;
    this.watched = false;
    if (this.visit || !game.wanted()) return false;
    this.landed(true);
    const time = game.tuning().launch;
    const { plan, memory } = drawLaunch(
      game.sets,
      game.facts(),
      game.memory.now,
      time,
      game.seed(),
    );
    game.memory.keep(memory);
    const { slots, end } = schedule(plan.lines, time, game.tuning().words);
    const cues = cuesOf(end, time);
    const stage = new LaunchStage(wearOf(game.build(), game.content), plan, cues);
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
      words: new Words(game.host, !memory.knowsSkip, game.tuning().words),
      radio: new Radio(game.bench, () => game.tuning().launch),
      audio: new LaunchAudio(game.bench, game.tuning, plan, cues),
      slots,
      cues,
      done,
      held: this.pressed(),
      elapsed: 0,
      last: null,
      away: false,
      line: -1,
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
    this.finish(true);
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
    if (visit.last !== null)
      visit.elapsed +=
        game.step() ?? (visit.away ? 0 : Math.min(now - visit.last, time.mostFrameMs));
    const first = visit.last === null;
    visit.away = false;
    visit.last = now;
    if (this.padPressed(visit)) {
      this.finish(true);
      return;
    }
    const { elapsed, slots, plan, words, radio, audio, cues } = visit;
    const at = slots.findIndex(({ from, to }) => elapsed >= from && elapsed < to);
    if (at !== visit.line) {
      visit.line = at;
      words.show(plan.lines, at);
      if (at >= 0) radio.click();
      if (at === 0 && plan.quirk !== 'no-hiss') radio.hissOn();
      if (at < 0 && elapsed >= (slots.at(-1)?.to ?? 0)) {
        radio.hushed();
        words.over();
      }
    }
    const slot = slots[visit.line];
    if (slot) words.level(elapsed - slot.from, slot.to - slot.from);
    words.fade(
      Math.max(
        1 - span(elapsed, 0, time.fadeInMs),
        span(elapsed, cues.end - time.fadeOutMs, cues.end),
      ),
    );
    stage.draw(studio, width, height, tuning, { ms: elapsed, dt, still: game.still() });
    if (first) visit.last = game.now();
    else audio.update(elapsed);
    if (elapsed >= cues.end) this.finish(false);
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
    if (!ours || !maySkip(event)) return;
    event.stopImmediatePropagation();
    // A controller makes keys up for the menus (screenKeys.ts): its buttons are seen to in padPressed.
    if (!event.isTrusted) return;
    // A key held down since before it came up repeats: that is not a new press.
    if (event.repeat || !this.armed(visit)) return;
    this.swallow.add(code);
    this.finish(true);
  }

  private click(event: PointerEvent): void {
    const { visit } = this;
    if (!visit || !(event.target instanceof Node) || !this.game.area.contains(event.target)) return;
    event.stopImmediatePropagation();
    // Cancelled, the mouse events that follow are not sent, so the run does not take them for a shot.
    event.preventDefault();
    if (this.armed(visit) && !this.back.isNow) this.finish(true);
  }

  private finish(skipped: boolean): void {
    const { visit, game } = this;
    if (!visit) return;
    this.visit = null;
    this.watched = !skipped;
    visit.radio.hushed();
    if (skipped) visit.audio.stop();
    else (this.after = visit.audio).over(visit.elapsed);
    visit.words.dispose();
    // Either way it is known by now that a press ends it, or that it ends.
    if (!game.memory.now.knowsSkip) game.memory.keep({ ...game.memory.now, knowsSkip: true });
    // Seen to its end, it is cut straight to the landing. Skipped, the run comes up out of the dark.
    if (this.studio) visit.stage.clear(this.studio, game.tuning(), skipped);
    game.present(null, !skipped);
    game.hold(false);
    visit.done();
  }
}
