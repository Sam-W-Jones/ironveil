import type { Tuning } from '../src/config/tuning';
import { makeNoise, type SoundBench } from '../src/game/synth';
import type { Plan } from '../src/launch/draw';
import { LaunchAudio } from '../src/launch/launchAudio';
import { Radio } from '../src/launch/radio';
import type { Slot } from '../src/launch/schedule';
import type { Cues } from '../src/launch/timeline';

const RATE = 44100;

/** Renders a launch's sound as the speakers would get it, one kind of it or all of it, to be measured. */
export async function hear(
  only: 'effects' | 'music' | 'radio' | 'all',
  { plan, cues, slots, tuning }: { plan: Plan; cues: Cues; slots: readonly Slot[]; tuning: Tuning },
): Promise<Float32Array> {
  const context = new OfflineAudioContext(1, Math.ceil((RATE * (cues.end + 1500)) / 1000), RATE);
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
  at(cues.end, () => audio.stop(false));
  return (await context.startRendering()).getChannelData(0);
}
