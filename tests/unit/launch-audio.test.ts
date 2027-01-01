import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { LaunchAudio } from '../../src/launch/launchAudio';
import { cuesOf } from '../../src/launch/timeline';
import { FakeContext, type Made } from './fakeAudio';

interface Gate {
  readonly made: Made;
  readonly gain: { readonly told: readonly (readonly [string, number, number])[] };
  disconnect(): void;
}

const cues = cuesOf(5000, defaultTuning().launch);

describe('the sound of a launch', () => {
  afterEach(() => void vi.useRealTimers());

  /** One that has played as far as `ms`, and what everything it makes goes through. */
  function played(ms: number) {
    const tuning = defaultTuning();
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
    for (let at = 0; at <= ms; at += 50) audio.update((context.currentTime = at / 1000) * 1000);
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
    audio.stop();
    const now = context.currentTime;
    for (const { gain } of gates) expect(gain.told).toEqual([['target', 0, now]]);
    expect(audio.holds).toBe(false);
    for (const spy of off) expect(spy).not.toHaveBeenCalled();
    audio.update(cues.fire + 400);
    audio.update(cues.tip + 100);
    expect(context.nodes).toHaveLength(before);
    vi.advanceTimersByTime(look.stopMs * 2);
    for (const spy of off) expect(spy).toHaveBeenCalledOnce();
  });

  /** One that has been watched to its end. */
  function seen() {
    vi.useFakeTimers();
    const all = played(cues.end);
    all.audio.over(cues.end);
    return all;
  }

  it('goes on past its last picture, and is cut off by the blow, which strikes the last of it', () => {
    const { audio, context, gates, look } = seen();
    const { currentTime: end, nodes } = context;
    // What is held then would last past the blow, which comes a beat later, and may come late.
    const blow = end + cues.beat / 1000;
    const heldOn = (): number => nodes.filter(({ to = 0 }) => to > blow + 0.3).length;
    expect(heldOn()).toBeGreaterThan(3);
    expect(audio.holds).toBe(true);
    const before = nodes.length;
    audio.update(cues.end + 100);
    expect(nodes).toHaveLength(before);
    context.currentTime = blow + 0.04;
    audio.strike(1);
    const struck = nodes.slice(before).filter(({ from }) => from !== undefined);
    expect(Math.min(...struck.map(({ from }) => from!))).toBeCloseTo(blow + 0.04, 6);
    // It has no more than that to say, however often it is struck.
    const after = nodes.length;
    audio.strike(1);
    expect(nodes).toHaveLength(after);
    // The run's music waits until the stroke has had its time, and no longer.
    expect(audio.holds).toBe(true);
    context.currentTime = blow + 0.05 + look.comesMs / 1000;
    expect(audio.holds).toBe(false);
    const off = gates.map((gate) => vi.spyOn(gate, 'disconnect'));
    vi.advanceTimersByTime(2000);
    for (const spy of off) expect(spy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(20000);
    for (const spy of off) expect(spy).toHaveBeenCalledOnce();
  });

  it('waits only so long for a blow that never comes', () => {
    const { audio, context, gates, look } = seen();
    const off = gates.map((gate) => vi.spyOn(gate, 'disconnect'));
    // All of it dies away by itself in that time.
    const ends = Math.max(...context.nodes.map(({ to = 0 }) => to));
    expect(ends).toBeLessThan(context.currentTime + look.waitMs / 1000);
    context.currentTime += look.waitMs / 1000 + 0.01;
    expect(audio.holds).toBe(false);
    vi.advanceTimersByTime(look.waitMs * 2 + 10);
    for (const spy of off) expect(spy).toHaveBeenCalledOnce();
    // Nor is it struck by anything before it is over.
    const early = played(cues.end - 1000);
    const { length } = early.context.nodes;
    early.audio.strike(1);
    expect(early.context.nodes).toHaveLength(length);
  });

  it('falls away at once where the landing is skipped, before its blow or after it', () => {
    for (const struck of [false, true]) {
      const { audio, context, gates } = seen();
      if (struck) audio.strike(1);
      const { length } = context.nodes;
      audio.stop();
      for (const { gain } of gates) expect(gain.told).toEqual([['target', 0, context.currentTime]]);
      expect(audio.holds).toBe(false);
      audio.strike(1);
      expect(context.nodes).toHaveLength(length);
      vi.useRealTimers();
    }
  });

  it('makes nothing, and holds nothing up, before the page may make a sound', () => {
    const tuning = defaultTuning();
    const plan = { quirk: null, look: { ring: 0 } };
    const audio = new LaunchAudio(
      () => null,
      () => tuning,
      plan as never,
      cues,
    );
    audio.update(100);
    audio.over(cues.end);
    audio.strike(1);
    expect(audio.holds).toBe(false);
    audio.stop();
  });
});
