import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import type { World } from '../../src/sim/world';
import { GaitSound } from '../../src/game/gaitSound';
import { SILENCE, type MechNoise } from '../../src/stage/mechNoise';

/** As much of an audio context as the steady sounds need: nodes that take whatever is set on them. */
function fakeContext(): AudioContext {
  const param = () => ({
    value: 0,
    setTargetAtTime() {},
    setValueAtTime() {},
    cancelScheduledValues() {},
  });
  const node = () => {
    const made = {
      gain: param(),
      frequency: param(),
      detune: param(),
      connect: (to: unknown) => to,
      start() {},
    };
    return made;
  };
  return {
    createGain: node,
    createBiquadFilter: node,
    createOscillator: node,
    createBufferSource: node,
  } as unknown as AudioContext;
}

const legs = (noise: Partial<MechNoise>): MechNoise => ({ ...SILENCE, ...noise });
const worldAt = (tick: number, refit: unknown = null) => ({ tick, refit }) as unknown as World;

/** What is asked for by a set of legs in a world that steps. */
function heard(noise: Partial<MechNoise>) {
  const sound = new GaitSound(fakeContext(), {} as AudioNode, {} as AudioBuffer);
  sound.update(worldAt(1), legs(noise), tuning, 0);
  return sound.state();
}

describe('the steady sounds of your legs', () => {
  it('rush by how hard the thrusters push, and hardest in a dash', () => {
    const [rest, full] = [heard({ rush: 0.3 }).rush, heard({ rush: 1 }).rush];
    expect(rest).toBeGreaterThan(0);
    expect(full).toBeGreaterThan(rest * 2);
    expect(heard({ rush: 1, dashing: true }).rush).toBeGreaterThan(full * 1.5);
    expect(heard({ rush: 1 }).tracks).toBe(0);
  });

  it('clatter by how fast the tracks run, without a rush', () => {
    const [slow, fast] = [heard({ tracks: 0.3 }), heard({ tracks: 1 })];
    expect(slow.tracks).toBeGreaterThan(0);
    expect(fast.tracks).toBeGreaterThan(slow.tracks);
    expect(fast.rush).toBe(0);
  });

  it('are silent for legs that walk', () => {
    expect(heard({ steps: 4, heavy: true })).toEqual({ rush: 0, tracks: 0 });
  });

  it('stop when the game waits, in the refit bay and without a world, and come back after', () => {
    const sound = new GaitSound(fakeContext(), {} as AudioNode, {} as AudioBuffer);
    const noise = legs({ rush: 1, tracks: 1 });
    const loud = (world: World | undefined, now: number): boolean => {
      sound.update(world, noise, tuning, now);
      const { rush, tracks } = sound.state();
      expect(rush > 0).toBe(tracks > 0);
      return rush > 0;
    };
    expect(loud(worldAt(1), 0)).toBe(true);
    // One slow frame is not a pause.
    expect(loud(worldAt(1), 0.05)).toBe(true);
    expect(loud(worldAt(1), 0.3)).toBe(false);
    expect(loud(worldAt(2), 0.32)).toBe(true);
    expect(loud(worldAt(3, {}), 0.34)).toBe(false);
    expect(loud(undefined, 0.36)).toBe(false);
  });
});
