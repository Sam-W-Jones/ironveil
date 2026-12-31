import { afterEach, describe, expect, it, vi } from 'vitest';
import { TAKE_IDS } from '../../src/config/launchSoundTuning';
import { defaultTuning } from '../../src/config/tuning';
import { LaunchAudio } from '../../src/launch/launchAudio';
import { scoreOf } from '../../src/launch/score';
import { TAKES } from '../../src/launch/takes';
import { cuesOf } from '../../src/launch/timeline';
import { FakeContext, type Made } from './fakeAudio';

interface Gate {
  readonly made: Made;
  readonly gain: { readonly told: readonly (readonly [string, number, number])[] };
  disconnect(): void;
}

const cues = cuesOf(5000, defaultTuning().launch);

describe.each(TAKE_IDS)('the sound of a launch with "%s"', (take) => {
  afterEach(() => void vi.useRealTimers());

  /** One that has played as far as `ms`, and what everything it makes goes through. */
  function played(ms: number) {
    const tuning = { ...defaultTuning() };
    tuning.launchMusic = { ...tuning.launchMusic, take };
    const context = new FakeContext();
    const out = context.createGain() as unknown as Gate;
    const score = context.createGain() as unknown as Gate;
    const made: Gate[] = [];
    const gain = context.createGain.bind(context);
    context.createGain = () => {
      const node = gain();
      made.push(node as unknown as Gate);
      return node;
    };
    const bench = { context, out, score, noise: context.createBuffer(1, 80, 80) };
    const plan = { quirk: null, look: { ring: 0 } };
    const audio = new LaunchAudio(
      () => bench as never,
      () => tuning,
      plan as never,
      cues,
    );
    for (let at = 0; at <= ms; at += 50) audio.update(at);
    const gates = made.filter(
      ({ made: { feeds } }) => feeds.has(out.made) || feeds.has(score.made),
    );
    return { audio, context, gates, look: tuning.launchMusic };
  }

  it('is shut in both its ways out when it is skipped at its loudest, and makes nothing more', () => {
    vi.useFakeTimers();
    const { audio, context, gates, look } = played(cues.fire + 200);
    expect(gates).toHaveLength(2);
    const off = gates.map((gate) => vi.spyOn(gate, 'disconnect'));
    // Not cut, which would click: it falls away, and is taken off once it cannot be heard.
    expect(gates.map(({ gain }) => gain.told.length)).toEqual([0, 0]);
    const before = context.nodes.length;
    audio.stop(true);
    for (const { gain } of gates) expect(gain.told).toEqual([['target', 0, 0]]);
    for (const spy of off) expect(spy).not.toHaveBeenCalled();
    audio.update(cues.fire + 400);
    audio.update(cues.open + 100);
    expect(context.nodes).toHaveLength(before);
    vi.advanceTimersByTime(look.stopMs * 2);
    for (const spy of off) expect(spy).toHaveBeenCalledOnce();
  });

  it('is turned to the level that makes it as loud as the others', () => {
    const tuning = defaultTuning();
    const { mix } = TAKES[take]({ cues, beat: cues.beat, rings: [] });
    const level = (times: number) => {
      const launchMusic = { ...tuning.launchMusic, [`${take}Level`]: times };
      return scoreOf(take, cues, { ...tuning, launchMusic }).mix.volume;
    };
    expect(level(1)).toBe(mix?.volume ?? 1);
    expect(level(0.5)).toBe((mix?.volume ?? 1) / 2);
  });
});
