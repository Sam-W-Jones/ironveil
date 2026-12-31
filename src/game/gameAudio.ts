import type { Tuning } from '../config/tuning';
import type { MusicDef } from '../data/musicSchemas';
import { SCENE_SOUNDS, type SceneSound } from '../data/sceneSchemas';
import type { World } from '../sim/world';
import { SILENCE, type MechNoise } from '../stage/mechNoise';
import { wantOf } from './musicRooms';
import { GaitSound, type GaitSoundState } from './gaitSound';
import { SCENE_SOUND_LOOKS } from './sceneSounds';
import { MusicPlayer, type MusicState } from './musicPlayer';
import { CUE_NAMES, CUES, CueReader, type Cue } from './soundCues';
import { Drone, ease, makeNoise, playSound, type SoundBench } from './synth';
import { VoiceLimit } from './voiceLimit';

/** The sound as the test hook and the debug panel see it. */
export interface SoundState {
  /** 'none' until the first key press or click makes the audio context. */
  readonly context: AudioContextState | 'none';
  readonly muted: boolean;
  /** The volume everything is heard at now: 0 while muted. */
  readonly volume: number;
  /** The volume the sounds of play alone are heard at, before the master volume. */
  readonly effects: number;
  /** Sounds played so far, of each kind. */
  readonly played: Readonly<Record<Cue, number>>;
  /** Steps of your mech's feet played so far, for legs that have any, and the steady sounds of the rest. */
  readonly steps: number;
  readonly legs: GaitSoundState;
  /** And of each kind a cutscene has. */
  readonly scenes: Readonly<Record<SceneSound, number>>;
  /** Sounds the limit skipped so far. */
  readonly dropped: number;
  /** The music: null until the audio context is made. */
  readonly music: MusicState | null;
}

/**
 * The game's sound (plan, task 10), straight through the Web Audio API, as
 * Phaser's own audio is off. Browsers only let a page start sound from a key
 * press or click, so the audio context is made in the first one. After that,
 * each frame plays the sounds for what happened since the last one, within
 * the voice limit, and keeps the drone going. It falls silent while the game
 * is paused in the background. The music (musicPlayer.ts) goes through the
 * same master volume and mute, with a volume of its own, and the sounds go
 * through a volume of their own, sound.effects.
 */
export class GameAudio {
  private readonly tuning: Tuning;
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private effects: GainNode | null = null;
  private score: GainNode | null = null;
  private musicPlayer: MusicPlayer | null = null;
  private drone: Drone | null = null;
  private gait: GaitSound | null = null;
  private noise: AudioBuffer | null = null;
  /** How many steps its feet had taken when last heard, and how many were played. */
  private stepped = 0;
  private steps = 0;
  private readonly cues = new CueReader();
  private readonly limit = new VoiceLimit();
  private readonly played = Object.fromEntries(CUE_NAMES.map((cue) => [cue, 0])) as Record<
    Cue,
    number
  >;
  private readonly heard = Object.fromEntries(SCENE_SOUNDS.map((name) => [name, 0])) as Record<
    SceneSound,
    number
  >;
  private muted = false;
  private paused = false;

  constructor(
    tuning: Tuning,
    private readonly music: ReadonlyMap<string, MusicDef>,
  ) {
    this.tuning = tuning;
    // On the window, before anything else sees them, so the debug panel's
    // own handling cannot hide them. They stay, in case the first one was a
    // key the browser does not count, such as Escape.
    const wake = (): void => this.wake();
    window.addEventListener('keydown', wake, { capture: true });
    window.addEventListener('pointerdown', wake, { capture: true });
  }

  /**
   * Each frame: plays the sounds due for what the world's tally counted since
   * the last frame, and for what your mech's legs do. `quiet` keeps the music
   * down, as at the title. `staged` leaves it out, and the drone and the
   * legs, while something plays a piece of its own: the music then begins
   * again from its first bar. `hushed` lets it fade away for a while.
   */
  update(
    world: World | undefined,
    quiet = false,
    legs: MechNoise = SILENCE,
    staged = false,
    hushed = false,
  ): void {
    // Read even while silent, so nothing waits to be heard late.
    const due = world ? this.cues.read(world.tally) : [];
    // The count starts again with a new mech.
    const stepped = legs.steps > this.stepped;
    this.stepped = legs.steps;
    const { context, master, effects, score, drone, noise } = this;
    if (!context || !master || !effects || !score || !drone || !noise) return;
    if (context.state !== 'running') return;
    const { sound } = this.tuning;
    const now = context.currentTime;
    const smooth = sound.attackMs / 1000;
    ease(master.gain, this.muted ? 0 : sound.volume, now, smooth);
    ease(effects.gain, sound.effects, now, smooth);
    ease(score.gain, this.tuning.music.volume, now, smooth);
    drone.update(staged ? { ...this.tuning.drone, volume: 0 } : this.tuning.drone, now, smooth);
    const want = world && wantOf(world, this.music, quiet);
    const { music } = this.tuning;
    const waits = staged || hushed;
    if (want) this.musicPlayer?.update(now, want, music, this.muted || staged, waits);
    // A staged piece has no room for the hum of the run that waits behind it.
    this.gait?.update(world, staged ? SILENCE : legs, this.tuning, now);
    if (stepped && !staged) this.step(legs.heavy, now);
    for (const cue of due) {
      const made = world && CUES[cue].sound(this.tuning, world);
      if (!made) continue;
      const limits = made.gapMs === undefined ? sound : { ...sound, minGapMs: made.gapMs };
      if (!this.limit.allow(cue, now * 1000, made.look.ms, limits)) continue;
      playSound(context, effects, noise, made.look, made.wave, smooth, sound.noiseCutoff);
      this.played[cue] += 1;
    }
  }

  /** What a sound of its own, such as the launch's radio, plays through: null until the audio context runs. */
  bench(): SoundBench | null {
    const { context, effects, score, noise } = this;
    if (!context || !effects || !score || !noise || context.state !== 'running') return null;
    const { attackMs, noiseCutoff } = this.tuning.sound;
    return { context, out: effects, score, noise, attackS: attackMs / 1000, noiseCutoff };
  }

  /** Feet coming down, within the same limit as the rest. */
  private step(heavy: boolean, now: number): void {
    const { context, effects, noise, tuning } = this;
    const { sound } = tuning;
    const look = heavy ? tuning.heavyStepSound : tuning.stepSound;
    if (!context || !effects || !noise) return;
    if (!this.limit.allow('step', now * 1000, look.ms, sound)) return;
    playSound(context, effects, noise, look, 'sine', sound.attackMs / 1000, sound.noiseCutoff);
    this.steps += 1;
  }

  /** One sound of a cutscene, within the same limit as the rest. */
  scene(name: SceneSound): void {
    const { context, effects, noise } = this;
    if (context?.state !== 'running' || !effects || !noise) return;
    const { sound } = this.tuning;
    const { group, wave } = SCENE_SOUND_LOOKS[name];
    const look = this.tuning[group];
    if (!this.limit.allow(`scene ${name}`, context.currentTime * 1000, look.ms, sound)) return;
    playSound(context, effects, noise, look, wave, sound.attackMs / 1000, sound.noiseCutoff);
    this.heard[name] += 1;
  }

  isMuted(): boolean {
    return this.muted;
  }

  /** The debug panel's switch. Not saved. */
  setMuted(on: boolean): void {
    this.muted = on;
  }

  /** While the game waits in the background. */
  pause(): void {
    this.paused = true;
    void this.context?.suspend();
  }

  resume(): void {
    this.paused = false;
    void this.context?.resume();
  }

  state(): SoundState {
    return {
      context: this.context?.state ?? 'none',
      muted: this.muted,
      volume: this.master?.gain.value ?? 0,
      effects: this.effects?.gain.value ?? 0,
      played: { ...this.played },
      steps: this.steps,
      legs: this.gait?.state() ?? { rush: 0, tracks: 0 },
      scenes: { ...this.heard },
      dropped: this.limit.dropped,
      music: this.musicPlayer?.state() ?? null,
    };
  }

  /** One line for the debug panel. */
  describe(): string {
    if (!this.context) return 'sound starts on a key press or click';
    if (this.context.state !== 'running') return 'sound paused';
    return this.muted ? 'sound muted' : 'sound on';
  }

  /** Makes the audio context in the first key press or click, or wakes it if a later one can. */
  private wake(): void {
    if (this.context) {
      if (this.context.state === 'suspended' && !this.paused) void this.context.resume();
      return;
    }
    if (typeof AudioContext === 'undefined') return;
    const context = new AudioContext();
    this.master = context.createGain();
    this.master.gain.value = 0;
    this.master.connect(context.destination);
    this.effects = context.createGain();
    this.effects.connect(this.master);
    this.score = context.createGain();
    this.score.connect(this.master);
    this.musicPlayer = new MusicPlayer(context, this.master, this.music);
    this.drone = new Drone(context, this.master);
    this.noise = makeNoise(context);
    this.gait = new GaitSound(context, this.effects, this.noise);
    this.context = context;
    if (this.paused) void context.suspend();
  }
}
