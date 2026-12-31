import type { Tuning } from '../config/tuning';
import type { SoundBench } from '../game/synth';
import { deskOf, type Desk } from './desk';
import type { Plan } from './draw';
import { effectsOf, type EffectCue } from './effects';
import { playEffect } from './effectVoices';
import { scoreOf, type Score } from './score';
import { gainOf, type Outlet } from './sources';
import type { Cues } from './timeline';
import { playNote } from './voices';

/** Sounds this late are left out, in milliseconds: a page that stood still does not play them all at once. */
const LATE = 90;
/** One that lasts is taken up late, for what is left of it, unless more than this share of it is gone. */
const GONE = 0.6;

/** The two mixes while a launch plays, and what they run through. */
interface Rig {
  readonly context: BaseAudioContext;
  readonly effects: Outlet;
  readonly music: Desk;
  /** What is turned down under the effects for the held breath, and for good by the blow of the landing. */
  readonly breath: GainNode;
  /** What the last word on their volume is, and what to take off the page at the end: the effects', and the music's. */
  readonly gates: readonly GainNode[];
}

/**
 * Plays a launch's sounds and its music. Each frame says where the launch is,
 * and whatever falls due shortly after is put on the audio clock, so that a
 * slow frame moves no note. After its last picture both go on by themselves,
 * until the landing's blow strikes them. It makes nothing until the audio
 * context runs.
 */
export class LaunchAudio {
  private readonly effects: readonly EffectCue[];
  private readonly score: Score;
  private nextEffect = 0;
  private nextNote = 0;
  private nextChoke = 0;
  private rig: Rig | null = null;
  private stage: 'plays' | 'waits' | 'over' = 'plays';
  /** From when on it has room for other music, on the audio clock, once its last picture is gone. */
  private free = 0;
  private leaving: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly bench: () => SoundBench | null,
    private readonly tuning: () => Tuning,
    { quirk, look }: Plan,
    cues: Cues,
  ) {
    const dark = quirk === 'ring-out' ? look.ring : -1;
    this.effects = effectsOf(cues, quirk, dark);
    this.score = scoreOf(cues, tuning(), dark);
  }

  /** Each frame, with the launch `ms` in. */
  update(ms: number): void {
    if (this.stage === 'plays') this.play(ms, ms + this.tuning().launchMusic.aheadMs);
  }

  /** Its last picture has been drawn, `ms` in: what is written past it goes on, and the blow is waited for. */
  over(ms: number): void {
    if (this.stage !== 'plays') return;
    this.play(ms, Infinity);
    this.stage = 'waits';
    if (!this.rig) return;
    const wait = this.tuning().launchMusic.waitMs / 1000;
    this.free = this.rig.context.currentTime + wait;
    // If nothing strikes, all of it has died away by itself soon after.
    this.leave(wait * 2);
  }

  /** The landing's blow, `strength` hard from 0 to 1: it cuts off the fall, and strikes the last of the music. */
  strike(strength: number): void {
    const { rig } = this;
    if (this.stage !== 'waits' || !rig) return;
    this.stage = 'over';
    const { launchMusic, launchVoices } = this.tuning();
    const now = rig.context.currentTime;
    rig.breath.gain.setTargetAtTime(0, now, launchMusic.chokeMs / 3000);
    rig.music.cut(now);
    let rings = 0;
    for (const note of this.score.last) {
      playNote(
        rig.music,
        { ...note, vel: note.vel * strength },
        now + note.at / 1000,
        launchVoices,
      );
      rings = Math.max(rings, (note.at + note.ms) / 1000);
    }
    this.free = now + launchMusic.comesMs / 1000;
    this.leave(rings + launchMusic.roomS);
  }

  /** Whether other music is to wait for it, once its last picture is gone. */
  get holds(): boolean {
    return this.rig !== null && this.rig.context.currentTime < this.free;
  }

  /** Cut short: it falls away at once. */
  stop(): void {
    const { rig } = this;
    this.stage = 'over';
    this.free = 0;
    if (!rig) return;
    const fade = this.tuning().launchMusic.stopMs / 1000;
    const now = rig.context.currentTime;
    for (const { gain } of rig.gates) {
      gain.cancelScheduledValues(now);
      gain.setTargetAtTime(0, now, fade / 4);
    }
    this.leave(fade * 1.6);
  }

  /** Puts on the audio clock whatever falls due until `until`, with the launch `ms` in. */
  private play(ms: number, until: number): void {
    const bench = this.bench();
    if (!bench) return;
    const { launchSound, launchMusic, launchVoices } = this.tuning();
    const { notes, chokes } = this.score;
    const rig = (this.rig ??= rigOf(bench, launchSound, launchMusic));
    const now = rig.context.currentTime;
    for (; this.nextEffect < this.effects.length; this.nextEffect++) {
      const cue = this.effects[this.nextEffect];
      if (cue.at > until) break;
      const late = Math.max(0, ms - cue.at);
      if (late > LATE && late > cue.ms * GONE) continue;
      const at = now + Math.max(0, cue.at - ms) / 1000;
      if (cue.what === 'hush') hold(rig, at, cue.ms / 1000, launchSound.hush);
      // Some begin a little before their moment.
      else playEffect(rig.effects, { ...cue, ms: cue.ms - late }, at + LEAD, launchSound);
    }
    for (; this.nextNote < notes.length; this.nextNote++) {
      const note = notes[this.nextNote];
      if (note.at > until) break;
      const late = Math.max(0, ms - note.at);
      if (late > LATE && late > note.ms * GONE) continue;
      const at = now + LEAD + Math.max(0, note.at - ms) / 1000;
      playNote(rig.music, late > LATE ? { ...note, ms: note.ms - late } : note, at, launchVoices);
    }
    for (; this.nextChoke < chokes.length; this.nextChoke++) {
      const choke = chokes[this.nextChoke];
      if (choke.at > until) break;
      const left = choke.ms - Math.max(0, ms - choke.at);
      if (left <= LATE) continue;
      rig.music.choke(now + LEAD + Math.max(0, choke.at - ms) / 1000, left / 1000, choke);
    }
  }

  /** Takes it off the page, `after` so many seconds, once there is nothing left of it to hear. */
  private leave(after: number): void {
    const { rig } = this;
    clearTimeout(this.leaving);
    this.leaving = setTimeout(() => {
      this.rig = null;
      rig?.gates.forEach((gate) => gate.disconnect());
    }, after * 1000);
  }
}

/** Everything is made this much later than its moment, in seconds, so that what leads up to a blow has room. */
const LEAD = 0.03;

function rigOf(
  { context, noise, out, score }: SoundBench,
  sound: Tuning['launchSound'],
  music: Tuning['launchMusic'],
): Rig {
  // Each has a gate of its own, which nothing else moves, for a skip to shut.
  const effectsGate = gainOf(context, out, 1);
  const musicGate = gainOf(context, score, 1);
  const effects = gainOf(context, effectsGate, 1);
  return {
    ...{ context, breath: effects },
    effects: { context, noise, out: gainOf(context, effects, sound.volume) },
    music: deskOf(context, musicGate, music),
    gates: [effectsGate, musicGate],
  };
}

/** The breath before the shot: everything drops away, and is back just before it. */
function hold({ breath: { gain } }: Rig, at: number, long: number, left: number): void {
  gain.setTargetAtTime(left, at, 0.03);
  gain.setTargetAtTime(1, at + long + LEAD - 0.008, 0.0015);
}
