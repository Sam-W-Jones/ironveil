import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { through } from '../../src/launch/curve';
import { greyAt } from '../../src/launch/fall/clouds';
import { layLand, STREETS, YARD } from '../../src/launch/fall/land';
import { aboveAt, highAt, sizeFrom } from '../../src/launch/fall/path';
import { cuesOf } from '../../src/launch/timeline';

const cues = cuesOf(5000, defaultTuning().launch);
const { tip, cloud, clear, brake, end, beat } = cues;
const FRAME = 1000 / 60;
const frames = (from: number, to: number): number[] =>
  Array.from({ length: Math.floor((to - from) / FRAME) }, (_, i) => from + i * FRAME);

describe('how far it has fallen', () => {
  it('is ever nearer the planet, and what is below grows faster and faster', () => {
    const highs = frames(tip, cloud).map((ms) => highAt(ms, cues));
    highs.slice(1).forEach((high, i) => expect(high).toBeLessThanOrEqual(highs[i]!));
    // How many times nearer it is after the second quarter of the way, and after the first.
    const at = (share: number) => highAt(tip + (cloud - tip) * share, cues);
    expect(at(0.25) / at(0.5)).toBeGreaterThan((at(0) / at(0.25)) * 1.4);
    // From a planet that takes less than half of the sky to one that is the whole of the ground.
    expect(sizeFrom(at(0))).toBeLessThan(70);
    expect(sizeFrom(at(1))).toBeGreaterThan(82);
  });

  it('is one speed from the cloud to the last burn, and ever slower from there, but still falling', () => {
    const fell = (ms: number) => aboveAt(ms, cues) - aboveAt(ms + FRAME, cues);
    const free = fell(clear);
    for (const ms of frames(clear, brake - FRAME)) expect(fell(ms) / free).toBeCloseTo(1, 3);
    const slower = frames(brake, end - FRAME).map(fell);
    slower.slice(1).forEach((now, i) => expect(now).toBeLessThan(slower[i]! + 1e-9));
    // The burn takes hold, and does not strike: there is no step in how fast it falls.
    expect(slower[0]! / free).toBeGreaterThan(0.94);
    expect(slower.at(-1)! / free).toBeGreaterThan(0.02);
    expect(slower.at(-1)! / free).toBeLessThan(0.15);
    // It is cut before it touches.
    expect(aboveAt(end, cues)).toBeGreaterThan(3);
    expect(aboveAt(end, cues)).toBeLessThan(12);
  });

  it('is all grey in the thick of the cloud, for a moment, and nowhere else', () => {
    expect(greyAt(cloud, cues)).toBe(0);
    expect(greyAt(cues.shots.air.to, cues)).toBeGreaterThan(0.95);
    expect(greyAt(cues.shots.under.from + 1, cues)).toBeGreaterThan(0.95);
    expect(greyAt(clear + beat, cues)).toBe(0);
  });
});

describe('the ground', () => {
  const land = layLand(731);

  it('is always the same from one seed, and another from another', () => {
    expect(layLand(731)).toEqual(land);
    expect(layLand(732)).not.toEqual(land);
  });

  it('has many small lamps and low blocks, and no more of them than can be drawn', () => {
    expect(land.lamps.length).toBeGreaterThan(2500);
    expect(land.lamps.length).toBeLessThan(9000);
    expect(land.blocks.length).toBeGreaterThan(400);
    expect(land.blocks.length).toBeLessThan(3000);
    expect(land.stacks.length).toBeGreaterThan(0);
  });

  it('has one bare dark yard under the way it falls, with nothing that it would strike', () => {
    const [cos, sin] = [Math.cos(STREETS.turn), Math.sin(STREETS.turn)];
    /** How far inside the yard a place is, along the streets: less than 0 is outside. */
    const inside = ({ x, z }: { x: number; z: number }): number =>
      Math.min(YARD.x - Math.abs(x * cos - z * sin), YARD.z - Math.abs(x * sin + z * cos));
    expect(land.lamps.filter((lamp) => inside(lamp) > 8)).toEqual([]);
    expect(land.blocks.filter((block) => inside(block) > 14)).toEqual([]);
    // It comes in on a slant, from behind the yard.
    const near = land.blocks.filter(({ x, z }) => Math.abs(x) < 60 && z < 0 && z > -160);
    for (const { high, z } of near) expect(high, `${z}`).toBeLessThan(26);
  });
});

describe('a way through marks', () => {
  const marks = [
    [0, 0],
    [1, 2],
    [3, 3],
    [4, 1],
  ] as const;

  it('goes through each of them, and never past one', () => {
    for (const [at, value] of marks) expect(through(at, marks)).toBeCloseTo(value);
    for (let t = -1; t <= 5; t += 0.01) {
      const now = through(t, marks);
      expect(now).toBeGreaterThanOrEqual(0);
      expect(now).toBeLessThanOrEqual(3);
    }
  });

  it('has no corner in it', () => {
    const pace = (t: number) => (through(t + 1e-4, marks) - through(t - 1e-4, marks)) / 2e-4;
    for (let t = 0; t < 4; t += 0.01) expect(Math.abs(pace(t + 0.01) - pace(t))).toBeLessThan(0.15);
  });
});
