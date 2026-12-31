import { describe, expect, it } from 'vitest';
import { Footfalls, type Stand, type Stepping } from '../../src/models/footfalls';

const stepping: Stepping = { slack: 1.6, time: 0.16, height: 0.8 };
const two: Stand[] = [
  { x: 1.5, z: 0, set: 0 },
  { x: -1.5, z: 0, set: 1 },
];
const four: Stand[] = [
  { x: 2, z: 2, set: 0 },
  { x: -2, z: 2, set: 1 },
  { x: 2, z: -2, set: 1 },
  { x: -2, z: -2, set: 0 },
];
const DT = 1 / 60;

/** Walks for `seconds` at (vx, vz) and calls `look` after each step. */
function walk(
  falls: Footfalls,
  [vx, vz]: readonly [number, number],
  seconds: number,
  look: (x: number, z: number) => void,
): void {
  let [x, z] = [0, 0];
  falls.plant(x, z, 0);
  for (let t = 0; t < seconds; t += DT) {
    x += vx * DT;
    z += vz * DT;
    falls.step(x, z, 0, vx, vz, DT);
    look(x, z);
  }
}

describe('footfalls', () => {
  it('stands each foot in its place, turned with the body', () => {
    const falls = new Footfalls(two, stepping);
    falls.plant(10, 20, Math.PI / 2);
    // Facing +x, the machine's left is -z.
    expect(falls.feet[0].x).toBeCloseTo(10, 9);
    expect(falls.feet[0].z).toBeCloseTo(18.5, 9);
  });

  it('never moves a planted foot', () => {
    const falls = new Footfalls(four, stepping);
    const last = falls.feet.map(() => ({ x: 0, z: 0, planted: false }));
    walk(falls, [9, 12], 3, () => {
      falls.feet.forEach((foot, i) => {
        const planted = foot.step === null;
        if (planted && last[i].planted) {
          expect(foot.x).toBe(last[i].x);
          expect(foot.z).toBe(last[i].z);
          expect(foot.lift).toBe(0);
        }
        last[i] = { x: foot.x, z: foot.z, planted };
      });
    });
  });

  it.each([
    ['two legs', two],
    ['four legs', four],
  ])('keeps a set on the ground and its feet under it, on %s', (_name, stands) => {
    const falls = new Footfalls(stands, stepping);
    let steps = 0;
    walk(falls, [0, 16], 3, (x, z) => {
      const flying = new Set(
        stands.filter((_, i) => falls.feet[i].step !== null).map((s) => s.set),
      );
      expect(flying.size).toBeLessThanOrEqual(1);
      steps += flying.size;
      for (const foot of falls.feet) expect(Math.hypot(foot.x - x, foot.z - z)).toBeLessThan(8);
    });
    expect(steps).toBeGreaterThan(20);
  });

  it.each([10, 20, 40])('leaves no planted foot far behind at %d units a second', (speed) => {
    const falls = new Footfalls(two, stepping);
    walk(falls, [0, speed], 3, (x, z) => {
      for (const foot of falls.feet) {
        if (foot.step !== null) continue;
        // Its slack, and what the body covers in the few frames before it lifts.
        expect(z - foot.z).toBeLessThan(stepping.slack + speed * DT * 3);
      }
    });
  });

  it('comes to rest when the body stops', () => {
    const falls = new Footfalls(two, stepping);
    let at = [0, 0];
    walk(falls, [10, 0], 1, (x, z) => (at = [x, z]));
    for (let i = 0; i < 60; i++) falls.step(at[0], at[1], 0, 0, 0, DT);
    const before = falls.feet.map((foot) => ({ ...foot }));
    falls.step(at[0], at[1], 0, 0, 0, DT);
    expect(falls.feet).toEqual(before);
    expect(falls.feet.every((foot) => foot.step === null)).toBe(true);
  });

  it('carries its feet along in a leap, and lands them all at once where they are', () => {
    const falls = new Footfalls(four, stepping);
    let z = 0;
    walk(falls, [0, 20], 0.5, (_x, at) => (z = at));
    const lags = falls.feet.map((foot, i) => foot.z - z - four[i].z);
    for (let i = 0; i < 12; i++) {
      z += 0.7;
      falls.carry(0, z, 0, 0, 0.7, 0.6, true);
      falls.feet.forEach((foot, j) => {
        // Never the other way, as a foot that steps under a dash would go.
        expect(foot.z - z - four[j].z).toBeCloseTo(lags[j] * 0.6 ** (i + 1), 6);
        expect(foot.step).not.toBeNull();
      });
    }
    const aloft = falls.feet.map((foot) => foot.z);
    falls.step(0, z, 0, 0, 0, DT);
    falls.feet.forEach((foot, i) => {
      expect(foot.step).toBeNull();
      expect(foot.z).toBeCloseTo(aloft[i], 9);
    });
  });
});
