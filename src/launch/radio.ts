import type { Tuning } from '../config/tuning';
import { ease, playSound, SILENT, type SoundBench, type SoundLook } from '../game/synth';

/** One short sound, from a few numbers. */
const look = (volume: number, hz: number, ms: number, drop: number, noise: number): SoundLook => ({
  volume,
  hz,
  ms,
  drop,
  noise,
});

/**
 * The sounds of a launch, made with the synth as the game's others are: the
 * radio's click before each line and the low hiss under it, a clamp letting
 * go, and the hatch. No voice. It makes nothing before the audio context runs.
 */
export class Radio {
  private hiss: { readonly level: GainNode; readonly source: AudioBufferSourceNode } | null = null;

  constructor(
    private readonly bench: () => SoundBench | null,
    private readonly tuning: () => Tuning['launch'],
  ) {}

  /** The short click that comes before a line. */
  click(): void {
    const { clickVolume, clickHz } = this.tuning();
    this.play(look(clickVolume, clickHz, 45, 0.45, 0.6), 'square');
  }

  /** A clamp letting go: a dull thump and a ring in the metal. */
  clamp(): void {
    this.play(look(this.tuning().clampVolume, 95, 380, 0.4, 0.35), 'triangle');
  }

  /** The hatch: a long low scrape that rises as the light comes up. */
  hatch(): void {
    this.play(look(this.tuning().hatchVolume, 70, 1600, 1.8, 0.85), 'sawtooth');
  }

  /** The hiss under the words, until `hushed`. */
  hissOn(): void {
    const bench = this.bench();
    if (!bench || this.hiss) return;
    const { context, out, noise, attackS } = bench;
    const { hissVolume, hissHz } = this.tuning();
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = hissHz;
    const level = context.createGain();
    level.gain.value = SILENT;
    source.connect(band).connect(level).connect(out);
    source.start();
    ease(level.gain, hissVolume, context.currentTime, attackS * 40);
    this.hiss = { level, source };
  }

  /** Lets the hiss die away. */
  hushed(): void {
    const { hiss } = this;
    const bench = this.bench();
    this.hiss = null;
    if (!hiss) return;
    const now = bench?.context.currentTime ?? 0;
    ease(hiss.level.gain, SILENT, now, 0.08);
    hiss.source.stop(now + 0.4);
    hiss.source.onended = () => hiss.level.disconnect();
  }

  private play(sound: SoundLook, wave: OscillatorType): void {
    const bench = this.bench();
    if (!bench) return;
    playSound(bench.context, bench.out, bench.noise, sound, wave, bench.attackS, bench.noiseCutoff);
  }
}
