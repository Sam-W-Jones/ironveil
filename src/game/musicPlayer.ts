import type { Tuning } from '../config/tuning';
import { LAYERS, type Layer, type MusicDef } from '../data/musicSchemas';
import { Conductor, type PlannedNote } from './musicConductor';
import type { Want } from './musicRooms';
import { ease, SILENT } from './synth';

/** The music as the test hook and the debug panel see it. */
export interface MusicState {
  /** Which layers are up, as of the last bar line the music planned. */
  readonly layers: Readonly<Record<Layer, boolean>>;
  /** The sector whose score plays, or null before it has begun. */
  readonly sector: string | null;
  /** Bars begun so far. */
  readonly bar: number;
  /** Notes started so far. */
  readonly notes: number;
  /** Notes skipped for want of nodes. */
  readonly skipped: number;
  /** Nodes the notes have sounding now. */
  readonly nodes: number;
  /** The music's own volume as it sounds now: 0 while muted. */
  readonly volume: number;
}

/** What a note is made of, by layer: the tone, and how it starts. */
const TONES: Record<Layer, { wave: OscillatorType; thump: number }> = {
  // A low, round saw, which its filter takes the edge off.
  bass: { wave: 'sawtooth', thump: 1 },
  // A tick that drops a little in pitch, like a muffled knock.
  pulse: { wave: 'triangle', thump: 1.5 },
  // Soft and thin, never bright.
  high: { wave: 'triangle', thump: 1 },
};
/** An oscillator and its envelope. */
const NODES_PER_NOTE = 2;
/** A fade takes about this many time constants of an exponential approach, to reach 95%. */
const FADE_TIME_CONSTANTS = 3;

/**
 * Plays the music through its own volume into `out` (plan, Phase 6): the
 * conductor decides the notes a little ahead, and each is made from an
 * oscillator, a gain for its envelope and its layer's shared filter. Each
 * frame's update does the scheduling, on the audio clock, so nothing drifts.
 */
export class MusicPlayer {
  private readonly conductor = new Conductor();
  private readonly bus: GainNode;
  private readonly filters: Record<Layer, BiquadFilterNode>;
  private readonly levels: Record<Layer, GainNode>;
  /** Each layer's level as last aimed for while it is up, to follow changes in the panel. */
  private readonly aimed: Record<Layer, number> = { bass: 0, pulse: 0, high: 0 };
  private live = 0;
  private started = 0;
  private skipped = 0;
  /** When it was last hushed, by the audio clock, or null while it is not. */
  private hushedAt: number | null = null;

  constructor(
    private readonly context: BaseAudioContext,
    out: AudioNode,
    readonly music: ReadonlyMap<string, MusicDef>,
  ) {
    this.bus = context.createGain();
    this.bus.gain.value = 0;
    this.bus.connect(out);
    const make = (): [BiquadFilterNode, GainNode] => {
      const level = context.createGain();
      level.gain.value = 0;
      level.connect(this.bus);
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.connect(level);
      return [filter, level];
    };
    const [bassF, bassL] = make();
    const [pulseF, pulseL] = make();
    const [highF, highL] = make();
    this.filters = { bass: bassF, pulse: pulseF, high: highF };
    this.levels = { bass: bassL, pulse: pulseL, high: highL };
  }

  /**
   * Each frame: follows the tuning and schedules what falls due in the
   * look-ahead. `now` is the audio clock; `silent` is true while muted, when
   * the clock still runs but no note is made. `hushed` fades it away, and it
   * begins again from its first bar once that is over.
   */
  update(now: number, want: Want, look: Tuning['music'], silent: boolean, hushed = false): void {
    const fade = look.hushMs / 1000;
    if (hushed) this.hushedAt ??= now;
    else if (this.hushedAt !== null) {
      this.hushedAt = null;
      this.conductor.restart();
    }
    const gone = this.hushedAt !== null && now - this.hushedAt > fade;
    const smooth = hushed && !silent ? fade / FADE_TIME_CONSTANTS : 0.02;
    ease(this.bus.gain, silent || hushed ? 0 : look.volume, now, smooth);
    const cutoffs: Record<Layer, number> = {
      bass: look.bassCutoff,
      pulse: look.pulseCutoff,
      high: look.highCutoff,
    };
    const levels: Record<Layer, number> = {
      bass: look.bassLevel,
      pulse: look.pulseLevel,
      high: look.highLevel,
    };
    for (const layer of LAYERS) ease(this.filters[layer].frequency, cutoffs[layer], now, 0.05);

    const plan = this.conductor.plan(now, want, {
      aheadS: look.lookAheadMs / 1000,
      lateS: look.lateMs / 1000,
      fadeBars: look.fadeBars,
    });
    for (const change of plan.levels) {
      this.aimed[change.layer] = change.on ? levels[change.layer] : 0;
      this.levels[change.layer].gain.setTargetAtTime(
        this.aimed[change.layer],
        Math.max(change.at, now),
        change.fadeS / FADE_TIME_CONSTANTS,
      );
    }
    // A level moved in the panel follows at once, for the layers that are up.
    const up = this.conductor.layers();
    for (const layer of LAYERS) {
      if (up[layer] && this.aimed[layer] !== levels[layer]) {
        this.aimed[layer] = levels[layer];
        this.levels[layer].gain.setTargetAtTime(levels[layer], now, 0.05);
      }
    }
    if (silent || gone) return;
    for (const note of plan.notes) this.play(note, now, look);
  }

  state(): MusicState {
    return {
      layers: this.conductor.layers(),
      sector: this.conductor.sector(),
      bar: this.conductor.bar(),
      notes: this.started,
      skipped: this.skipped,
      nodes: this.live,
      volume: this.bus.gain.value,
    };
  }

  /** One note: an oscillator through an envelope into its layer's filter. */
  private play(note: PlannedNote, now: number, look: Tuning['music']): void {
    const { layer } = note;
    const written = layer === 'pulse' ? look.pulseMs / 1000 : note.length * legato(layer, look);
    const start = Math.max(note.at, now);
    const end = note.at + written;
    if (end <= start) return;
    if (this.live + NODES_PER_NOTE > look.maxNodes) {
      this.skipped += 1;
      return;
    }
    const attack = Math.min(look.attackMs / 1000, (end - start) / 2);
    const release = Math.min(look.releaseMs / 1000, end - start - attack);
    const hold = end - release;

    const envelope = this.context.createGain();
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(note.vel, start + attack);
    envelope.gain.setValueAtTime(note.vel, hold);
    envelope.gain.exponentialRampToValueAtTime(SILENT, end);
    envelope.connect(this.filters[layer]);

    const tone = TONES[layer];
    const osc = this.context.createOscillator();
    osc.type = tone.wave;
    osc.frequency.setValueAtTime(note.hz * tone.thump, start);
    if (tone.thump !== 1) osc.frequency.exponentialRampToValueAtTime(note.hz, start + 0.03);
    osc.connect(envelope);
    osc.start(start);
    osc.stop(end + 0.02);
    this.live += NODES_PER_NOTE;
    this.started += 1;
    // Once it has ended it leaves the graph, and the browser can let it go.
    osc.onended = () => {
      envelope.disconnect();
      this.live -= NODES_PER_NOTE;
    };
  }
}

const legato = (layer: Layer, look: Tuning['music']): number =>
  layer === 'bass' ? look.bassLegato : look.highLegato;
