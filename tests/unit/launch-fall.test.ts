import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { through } from '../../src/launch/curve';
import { greyAt } from '../../src/launch/fall/clouds';
import { layLand } from '../../src/launch/fall/land';
import { STREETS, YARD } from '../../src/launch/fall/streets';
import { firstLanding, loadBuiltInScenes } from '../../src/data/sceneContent';
import { aboveAt, highAt, LEFT, sizeFrom, SLANT } from '../../src/launch/fall/path';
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

  it('is faster and faster from the cloud to the last burn, which is late and short, and ever slower from there, but still falling', () => {
    const fell = (ms: number) => aboveAt(ms, cues) - aboveAt(ms + FRAME, cues);
    const free = fell(brake - FRAME);
    const faster = frames(clear, brake - FRAME).map(fell);
    faster.slice(1).forEach((now, i) => expect(now).toBeGreaterThan(faster[i]!));
    expect(free / faster[0]!).toBeGreaterThan(1.5);
    expect(end - brake).toBeLessThan((brake - clear) / 3);
    const slower = frames(brake, end - FRAME).map(fell);
    slower.slice(1).forEach((now, i) => expect(now).toBeLessThan(slower[i]! + 1e-9));
    // The burn takes hold, and does not strike: there is no step in how fast it falls.
    expect(slower[0]! / free).toBeGreaterThan(0.94);
    expect(slower.at(-1)! / free).toBeGreaterThan(0.1);
    expect(slower.at(-1)! / free).toBeLessThan(0.25);
    // It is cut before it touches, with the whole of it still over the floor.
    expect(aboveAt(end, cues)).toBeCloseTo(LEFT, 6);
    expect(LEFT).toBeGreaterThan(20);
  });

  it('goes on in the landing from where it was cut: as high, on the same slant and as fast', () => {
    const scene = firstLanding(loadBuiltInScenes())!;
    const { scenes } = defaultTuning();
    const seconds = (scenes.landingMs * scene.length) / 1000;
    const { path } = scene.cast.mech!;
    const from = path[0]!;
    const down = path.find(({ up }) => up === 0)!;
    expect(from.up).toBeCloseTo(LEFT, 6);
    expect(from.ahead).toBeCloseTo(-LEFT * SLANT, 0);
    expect(from.hidden).toBe(false);
    // The blow is a beat after the cut.
    const falls = (down.at - from.at) * seconds;
    expect(falls * 1000).toBeGreaterThan(beat * 0.95);
    expect(falls * 1000).toBeLessThan(beat * 1.05);
    const before = (aboveAt(end - FRAME, cues) - aboveAt(end, cues)) / (FRAME / 1000);
    expect(LEFT / falls / before).toBeGreaterThan(0.8);
    expect(LEFT / falls / before).toBeLessThan(1.25);
    // And its fire is lit from the first picture, until just before it touches.
    const fire = scene.cues.find(({ kind }) => kind === 'jets') as { at: number; until: number };
    expect(fire.at).toBe(0);
    expect(fire.until).toBeGreaterThan(down.at * 0.6);
    expect(fire.until).toBeLessThan(down.at);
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
