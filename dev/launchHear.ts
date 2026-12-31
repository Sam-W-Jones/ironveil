import type { Tuning } from '../src/config/tuning';
import { makeNoise, type SoundBench } from '../src/game/synth';
import { deskOf } from '../src/launch/desk';
import type { Plan } from '../src/launch/draw';
import { LaunchAudio } from '../src/launch/launchAudio';
import { Radio } from '../src/launch/radio';
import type { Slot } from '../src/launch/schedule';
import type { Choke, Timed } from '../src/launch/score';
import { gainOf } from '../src/launch/sources';
import type { Cues } from '../src/launch/timeline';
import { playNote } from '../src/launch/voices';

const RATE = 44100;

/** How much is heard after the blow, in milliseconds: until the last of it has rung out. */
const RINGS = 5000;

/**
 * Renders a launch's sound as the speakers would get it, one kind of it or all of it, to be
 * measured, with the landing's blow a beat after its last picture: one side alone, or with
 * `sides` 2 both, a sample of each in turn.
 */
export async function hear(
  only: 'effects' | 'music' | 'radio' | 'all',
  { plan, cues, slots, tuning }: { plan: Plan; cues: Cues; slots: readonly Slot[]; tuning: Tuning },
  sides: 1 | 2 = 1,
): Promise<Float32Array> {
  const length = Math.ceil((RATE * (cues.end + cues.beat + RINGS)) / 1000);
  const context = new OfflineAudioContext(sides, length, RATE);
  const master = context.createGain();
  master.gain.value = tuning.sound.volume;
  master.connect(context.destination);
  const into = (volume: number, wanted: boolean): GainNode => {
    const gain = context.createGain();
    gain.gain.value = volume;
    if (wanted) gain.connect(master);
    return gain;
  };
  const bench = (radio: boolean): SoundBench => ({
    context,
    out: into(tuning.sound.effects, only === 'all' || only === (radio ? 'radio' : 'effects')),
    score: into(tuning.music.volume, only === 'all' || only === 'music'),
    noise,
    attackS: tuning.sound.attackMs / 1000,
    noiseCutoff: tuning.sound.noiseCutoff,
  });
  const noise = makeNoise(context);
  const ahead = { ...tuning, launchMusic: { ...tuning.launchMusic, aheadMs: 1e9 } };
  const main = bench(false);
  const audio = new LaunchAudio(
    () => main,
    () => ahead,
    plan,
    cues,
  );
  audio.update(0);
  const voice = bench(true);
  const radio = new Radio(
    () => voice,
    () => tuning.launch,
  );
  const at = (ms: number, act: () => void): void =>
    void context.suspend(ms / 1000).then(() => {
      act();
      return context.resume();
    });
  slots.forEach(({ from }, i) =>
    at(from, () => {
      radio.click();
      if (i === 0 && plan.quirk !== 'no-hiss') radio.hissOn();
    }),
  );
  at(slots.at(-1)?.to ?? 100, () => radio.hushed());
  at(cues.end, () => audio.over(cues.end));
  at(cues.end + cues.beat, () => audio.strike(1));
  const heard = await context.startRendering();
  return sides === 1 ? heard.getChannelData(0) : inTurn(heard);
}

/** Renders some notes through the music's desk, as loud as the speakers would get them, both sides. */
export async function hearNotes(
  notes: readonly Timed[],
  chokes: readonly Choke[],
  ms: number,
  { launchMusic, launchVoices, music, sound }: Tuning,
): Promise<Float32Array> {
  const context = new OfflineAudioContext(2, Math.ceil((RATE * ms) / 1000), RATE);
  const out = gainOf(context, context.destination, music.volume * sound.volume);
  const desk = deskOf(context, out, launchMusic);
  for (const note of notes) playNote(desk, note, note.at / 1000, launchVoices);
  for (const choke of chokes) desk.choke(choke.at / 1000, choke.ms / 1000, choke);
  return inTurn(await context.startRendering());
}

/** Both sides of a sound, a sample of each in turn. */
function inTurn(heard: AudioBuffer): Float32Array {
  const both = new Float32Array(heard.length * 2);
  for (const side of [0, 1]) heard.getChannelData(side).forEach((s, i) => (both[i * 2 + side] = s));
  return both;
}
