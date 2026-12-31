import { LAYERS, type Layer, type MusicDef } from '../data/musicSchemas';
import type { Want } from './musicRooms';
import { barSeconds, notesBetween, stepSeconds, type ScoreNote } from './musicScore';

/**
 * The music's clock (plan, Phase 6): the part that decides, a little ahead
 * of time, which notes start when on the audio clock, and when layers join
 * or leave. It touches no Web Audio, only numbers, so tests can run it. Every
 * change, to the layers or to another sector's score, happens on a bar line.
 */

/** A note on the audio clock. */
export interface PlannedNote extends ScoreNote {
  /** When it starts on the audio clock, in seconds. */
  readonly at: number;
}

/** A layer joining or leaving, from a bar line. */
export interface LevelChange {
  readonly layer: Layer;
  readonly at: number;
  readonly on: boolean;
  /** How long it takes to join or leave. */
  readonly fadeS: number;
}

export interface Plan {
  readonly notes: PlannedNote[];
  readonly levels: LevelChange[];
}

export interface ConductorSettings {
  /** Notes are decided this far ahead of the audio clock, in seconds. */
  readonly aheadS: number;
  /** A stall longer than this skips what it missed, in seconds. */
  readonly lateS: number;
  readonly fadeBars: number;
}

/** A moment before the first bar, so its first notes are not already late. */
const LEAD_IN_S = 0.05;
/** A fading layer's notes are dropped once it is this many fades past a bar line: it is below 1% by then. */
const FADE_TAIL = 1.5;

interface Section {
  readonly def: MusicDef;
  /** The audio clock's time of this score's first bar. */
  readonly start: number;
}

export class Conductor {
  private section: Section | null = null;
  /** Bars of the current score that have started. */
  private started = 0;
  /** Bars of earlier scores. */
  private before = 0;
  /** Notes before this time on the audio clock are already planned. */
  private planned = 0;
  private readonly up: Record<Layer, boolean> = { bass: false, pulse: false, high: false };
  /** After this time on the audio clock, a layer that left has no audible notes. */
  private readonly until: Record<Layer, number> = { bass: 0, pulse: 0, high: 0 };

  /** Decides what to start up to `now + aheadS`, and what changes on the bar lines within it. */
  plan(now: number, want: Want, settings: ConductorSettings): Plan {
    const notes: PlannedNote[] = [];
    const levels: LevelChange[] = [];
    const end = now + settings.aheadS;
    if (!this.section) {
      this.section = { def: want.music, start: now + LEAD_IN_S };
      this.planned = this.section.start;
    } else if (this.planned < now - settings.lateS) {
      this.skipTo(now);
    }
    // Each pass plans up to the next bar line, then starts that bar if it is in reach.
    for (let pass = 0; pass < 64; pass++) {
      const { def, start } = this.section;
      const barStart = start + this.started * barSeconds(def);
      const stop = Math.min(end, barStart);
      if (stop > this.planned) {
        this.addNotes(this.section, stop, notes);
        this.planned = stop;
      }
      if (barStart >= end) break;
      this.startBar(barStart, want, settings, levels);
    }
    return { notes, levels };
  }

  /** Begins the score again from its first bar with the next plan, in the layers that are up. */
  restart(): void {
    this.before += this.started;
    this.started = 0;
    this.section = null;
  }

  /** Which layers are up as of the last bar line planned. */
  layers(): Readonly<Record<Layer, boolean>> {
    return { ...this.up };
  }

  /** The sector whose score is playing, or null before the first bar. */
  sector(): string | null {
    return this.section?.def.id ?? null;
  }

  /** Bars started so far, over every score. */
  bar(): number {
    return this.before + this.started;
  }

  /** After a stall: gives up the notes it missed and carries on from the next step on the same grid. */
  private skipTo(now: number): void {
    const { def, start } = this.section!;
    const step = stepSeconds(def);
    const next = Math.max(0, Math.ceil((now - start) / step - 1e-9));
    this.planned = start + next * step;
    // Bar lines it passed are not started late; their layers change on the next one.
    const barLength = barSeconds(def);
    while (start + this.started * barLength < this.planned) this.started += 1;
  }

  private startBar(at: number, want: Want, settings: ConductorSettings, levels: LevelChange[]) {
    if (want.music.id !== this.section!.def.id) {
      this.before += this.started;
      this.started = 0;
      this.section = { def: want.music, start: at };
    }
    const fadeS = settings.fadeBars * barSeconds(this.section!.def);
    for (const layer of LAYERS) {
      if (want.layers[layer] === this.up[layer]) continue;
      this.up[layer] = want.layers[layer];
      this.until[layer] = want.layers[layer] ? Infinity : at + fadeS * FADE_TAIL;
      levels.push({ layer, at, on: want.layers[layer], fadeS });
    }
    this.started += 1;
  }

  private addNotes({ def, start }: Section, stop: number, out: PlannedNote[]): void {
    for (const layer of LAYERS) {
      for (const note of notesBetween(def, layer, this.planned - start, stop - start)) {
        const at = start + note.time;
        if (at < this.until[layer]) out.push({ ...note, at });
      }
    }
  }
}
