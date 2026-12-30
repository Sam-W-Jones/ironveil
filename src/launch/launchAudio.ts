import type { Tuning } from '../config/tuning';
import type { SoundBench } from '../game/synth';
import type { Plan } from './draw';
import { effectsOf, type EffectCue } from './effects';
import { playEffect } from './effectVoices';
import { scoreOf, type Note } from './score';
import type { Cues } from './timeline';
import { playNote, roomOf, type Desk } from './voices';

/** Sounds this late are left out, in milliseconds: a page that stood still does not play them all at once. */
const LATE = 90;

/** The two mixes while a launch plays, and what they run through. */
interface Rig {
  readonly context: BaseAudioContext;
  readonly effects: Desk;
  readonly music: Desk;
  /** What the last word on their volume is, and what to take off the page at the end. */
  readonly gates: readonly GainNode[];
}

/**
 * Plays a launch's sounds and its music. Each frame says where the launch is,
 * and whatever falls due shortly after is put on the audio clock, so that a
 * slow frame moves no note. It makes nothing until the audio context runs.
 */
export class LaunchAudio {
  private readonly effects: readonly EffectCue[];
  private readonly notes: readonly Note[];
  private nextEffect = 0;
  private nextNote = 0;
  private rig: Rig | null = null;
  private stopped = false;

  constructor(
    private readonly bench: () => SoundBench | null,
    private readonly tuning: () => Tuning,
    { quirk, look }: Plan,
    cues: Cues,
  ) {
    const dark = quirk === 'ring-out' ? look.ring : -1;
    this.effects = effectsOf(cues, quirk, dark);
    this.notes = scoreOf(cues, dark);
  }

  /** Each frame, with the launch `ms` in. */
  update(ms: number): void {
    const bench = this.bench();
    if (!bench || this.stopped) return;
    const { launchSound, launchMusic } = this.tuning();
    const rig = (this.rig ??= rigOf(bench, launchSound, launchMusic));
    const now = rig.context.currentTime;
    const until = ms + launchMusic.aheadMs;
    for (; this.nextEffect < this.effects.length; this.nextEffect++) {
      const cue = this.effects[this.nextEffect];
      if (cue.at > until) break;
      // One that lasts is taken up late, for what is left of it.
      const late = Math.max(0, ms - cue.at);
      if (late > LATE && late > cue.ms * 0.6) continue;
      const at = now + Math.max(0, cue.at - ms) / 1000;
      if (cue.what === 'hush') hold(rig, at, cue.ms / 1000, launchSound.hush);
      // Some begin a little before their moment.
      else playEffect(rig.effects, { ...cue, ms: cue.ms - late }, at + LEAD, launchSound);
    }
    for (; this.nextNote < this.notes.length; this.nextNote++) {
      const note = this.notes[this.nextNote];
      if (note.at > until) break;
      if (ms - note.at > LATE) continue;
      playNote(rig.music, note, now + LEAD + Math.max(0, note.at - ms) / 1000, launchMusic);
    }
  }

  /** Lets everything die away: at once if it was skipped, and in its own time if it was over. */
  stop(skipped: boolean): void {
    const { rig } = this;
    this.stopped = true;
    this.rig = null;
    if (!rig) return;
    const { launchMusic: look } = this.tuning();
    const fade = skipped ? look.stopMs / 1000 : look.roomS;
    const now = rig.context.currentTime;
    for (const { gain } of rig.gates) {
      gain.cancelScheduledValues(now);
      gain.setTargetAtTime(0, now, fade / 4);
    }
    setTimeout(() => rig.gates.forEach((gate) => gate.disconnect()), fade * 1600);
  }
}

/** Everything is made this much later than its moment, in seconds, so that what leads up to a blow has room. */
const LEAD = 0.03;

function rigOf(bench: SoundBench, sound: Tuning['launchSound'], music: Tuning['launchMusic']): Rig {
  const { context, noise } = bench;
  const mix = (level: number, to: AudioNode): [GainNode, GainNode] => {
    // The first is turned down for the held breath, and the second is what a skip shuts.
    const gate = context.createGain();
    const volume = context.createGain();
    volume.gain.value = level;
    volume.connect(gate).connect(to);
    return [volume, gate];
  };
  const [effects, effectsGate] = mix(sound.volume, bench.out);
  const [notes, notesGate] = mix(music.volume, bench.score);
  const room = context.createConvolver();
  room.buffer = roomOf(context, music.roomS);
  const wet = context.createGain();
  wet.gain.value = music.room;
  notes.connect(room).connect(wet).connect(notesGate);
  return {
    context,
    effects: { context, noise, out: effects },
    music: { context, noise, out: notes },
    gates: [effectsGate, notesGate],
  };
}

/** The breath before the shot: everything drops away, and is back just before it. */
function hold({ gates: [effects] }: Rig, at: number, long: number, left: number): void {
  const { gain } = effects;
  gain.setTargetAtTime(left, at, 0.03);
  gain.setTargetAtTime(1, at + long + LEAD - 0.008, 0.0015);
}
