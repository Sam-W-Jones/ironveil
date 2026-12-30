import type { Tuning } from '../config/tuning';
import type { World } from '../sim/world';
import type { MechNoise } from '../stage/mechNoise';
import { ease } from './synth';

/** The world counts as waiting once it has not stepped for this long, in seconds. */
const WAITING = 0.1;
/** How quickly the steady sounds follow what the legs do, in seconds: no slower than the flames. */
const FOLLOW = 0.05;

/** The steady sounds of your mech's legs, as the test hook sees them. */
export interface GaitSoundState {
  /** How loud the thrusters and the tracks are being asked to be, before the volumes over them. */
  readonly rush: number;
  readonly tracks: number;
}

/**
 * What is heard of your mech's legs for as long as they work: the rush of
 * thrusters, by how hard they push, and the clatter of tracks, by how fast
 * they run. Both fall silent as soon as the world stops stepping, whatever
 * it waits for: a menu, the refit bay or a scene.
 */
export class GaitSound {
  private readonly rush: { muffle: BiquadFilterNode; level: GainNode };
  private readonly clatter: { beat: OscillatorNode; ring: BiquadFilterNode; level: GainNode };
  private readonly rumble: OscillatorNode;
  private tick = -1;
  private stepped = Number.NEGATIVE_INFINITY;
  private asked: GaitSoundState = { rush: 0, tracks: 0 };

  constructor(context: AudioContext, out: AudioNode, noise: AudioBuffer) {
    const level = (): GainNode => {
      const gain = context.createGain();
      gain.gain.value = 0;
      gain.connect(out);
      return gain;
    };
    const filter = (type: BiquadFilterType): BiquadFilterNode => {
      const made = context.createBiquadFilter();
      made.type = type;
      return made;
    };
    const hiss = context.createBufferSource();
    hiss.buffer = noise;
    hiss.loop = true;
    this.rush = { muffle: filter('lowpass'), level: level() };
    hiss.connect(this.rush.muffle).connect(this.rush.level);
    // Each link that comes down lets a little of the hiss through, and rings.
    this.clatter = { beat: context.createOscillator(), ring: filter('bandpass'), level: level() };
    const { beat, ring } = this.clatter;
    beat.type = 'sawtooth';
    const gate = context.createGain();
    gate.gain.value = 0.35;
    const depth = context.createGain();
    depth.gain.value = -0.35;
    beat.connect(depth).connect(gate.gain);
    hiss.connect(ring).connect(gate).connect(this.clatter.level);
    this.rumble = context.createOscillator();
    this.rumble.type = 'triangle';
    const under = context.createGain();
    under.gain.value = 0.3;
    this.rumble.connect(under).connect(gate);
    hiss.start();
    beat.start();
    this.rumble.start();
  }

  /** Follows what the legs do now. Without a world, or with one that waits, both go quiet. */
  update(world: World | undefined, noise: MechNoise, tuning: Tuning, now: number): void {
    if (world && world.tick !== this.tick) {
      this.tick = world.tick;
      this.stepped = now;
    }
    const waits = !world || world.refit !== null || now - this.stepped > WAITING;
    const { rushSound, trackSound } = tuning;
    const rush = waits ? 0 : Math.min(1, noise.rush);
    const tracks = waits ? 0 : noise.tracks;
    const loud = noise.dashing ? rushSound.dash : rush;
    this.asked = {
      rush: rush > 0 ? rushSound.volume * loud : 0,
      tracks: trackSound.volume * Math.sqrt(tracks),
    };
    ease(this.rush.level.gain, this.asked.rush, now, FOLLOW);
    const pitch = rushSound.restHz + (rushSound.fullHz - rushSound.restHz) * Math.min(1.5, loud);
    ease(this.rush.muffle.frequency, pitch, now, FOLLOW);
    ease(this.clatter.level.gain, this.asked.tracks, now, FOLLOW);
    ease(this.clatter.beat.frequency, Math.max(1, trackSound.linksHz * tracks), now, FOLLOW);
    ease(this.clatter.ring.frequency, trackSound.hz, now, FOLLOW);
    ease(this.rumble.frequency, trackSound.rumbleHz * (0.7 + 0.3 * tracks), now, FOLLOW);
  }

  state(): GaitSoundState {
    return this.asked;
  }
}
