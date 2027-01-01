import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { shiver } from '../../src/launch/curve';
import { levelled } from '../../src/launch/levels';
import { shakeAt } from '../../src/launch/shake';
import { cuesOf } from '../../src/launch/timeline';

// What can be held without a picture. The picture itself is measured with the script
// that follows WCAG 2.3.1, which the project does not keep: it needs Python.
const tuning = defaultTuning();
const look = tuning.launchCamera;
const light = tuning.launchLight;
const world = tuning.launchWorld;
const quick = { ...tuning.launch, beatMs: 336 };
const SPEEDS = [61, 97, 37];

describe('a launch that is safe to watch', () => {
  it('never has more than three of its great moments in a second, even at the quickest beat', () => {
    const cues = cuesOf(5000, quick);
    // The ride's gates come once a beat, and the shot and the muzzle stand on their own beats.
    expect(cues.beat).toBeGreaterThanOrEqual(1000 / 3);
    const times = [cues.fire, cues.muzzle];
    for (let i = 1; i < times.length; i++) {
      expect(times[i] - times[i - 1]).toBeGreaterThan(1000 / 3);
    }
  });

  it('keeps the shot, the muzzle, the fall and its last burn whole beats apart at any tempo', () => {
    for (const beatMs of [336, 476, 900]) {
      const cues = cuesOf(5000, { ...tuning.launch, beatMs });
      expect(cues.muzzle - cues.fire).toBeGreaterThanOrEqual(cues.beat * 2);
      expect(cues.tip - cues.muzzle).toBeGreaterThanOrEqual(cues.beat);
      expect(cues.brake - cues.clear).toBeGreaterThanOrEqual(cues.beat * 2);
    }
  });

  it('shivers the camera slowly enough, under five times a second at its fastest', () => {
    const fastest = (Math.max(...SPEEDS) * look.shiverRate) / (2 * Math.PI);
    expect(fastest).toBeLessThan(5);
    // And it is the rate that does it: the shiver itself keeps its shape.
    expect(shiver(0.3, 2, 1)).not.toBe(shiver(0.3, 2, look.shiverRate));
    for (let t = 0; t < 3; t += 0.01)
      expect(Math.abs(shiver(t, 1, look.shiverRate))).toBeLessThanOrEqual(1);
  });

  it('moves the camera no faster between two pictures than the slow shiver allows', () => {
    const cues = cuesOf(5000, tuning.launch);
    const at = cues.muzzle;
    let most = 0;
    for (let ms = at - 400; ms < at + 1200; ms += 1000 / 60) {
      const a = shakeAt(ms, ms / 1000, cues, look);
      const b = shakeAt(ms + 1000 / 60, (ms + 1000 / 60) / 1000, cues, look);
      most = Math.max(most, ...a.map((v, i) => Math.abs(b[i] - v)));
    }
    expect(most).toBeLessThan(2);
  });

  it('lets distance fade the barrel, so that far detail cannot flicker', () => {
    expect(light.haze).toBeGreaterThan(0);
    expect(light.hazeLevel).toBeGreaterThan(0);
    expect(light.hazeLevel).toBeLessThan(0.5);
  });

  it('keeps the ring bars down once the shot is away, and the ride lanes few', () => {
    expect(light.barAfter).toBeLessThanOrEqual(0.5);
    expect(world.lanes).toBeLessThanOrEqual(60);
    expect(look.rideRoll).toBeLessThanOrEqual(0.5);
  });

  it('keeps the sun and the ship windows low against the whipping camera', () => {
    // Each shot has its own share of them now, so what counts is what there is while the camera whips by.
    const cues = cuesOf(5000, tuning.launch);
    for (
      let ms = cues.muzzle + cues.beat * 0.2;
      ms < cues.muzzle + cues.beat * 1.4;
      ms += 1000 / 60
    ) {
      const now = levelled(tuning, 'out', ms, cues).launchLight;
      expect(now.sun).toBeLessThanOrEqual(3);
      expect(now.windows).toBeLessThanOrEqual(0.5);
    }
  });

  it('spreads the turns of the fall over beats, and over a long smear', () => {
    const cues = cuesOf(5000, tuning.launch);
    expect(cues.shots.over.to - cues.tip).toBeGreaterThan(cues.beat * 2);
    expect(cues.brake - cues.clear).toBeGreaterThan(cues.beat * 2);
    expect(look.shutterMs).toBeGreaterThanOrEqual(13);
  });

  it('keeps the grey of the cloud dark, as it fills the whole picture', () => {
    const { r, g, b } = new Color(tuning.launchFall.cloudColour);
    expect(0.2126 * r + 0.7152 * g + 0.0722 * b).toBeLessThan(0.09);
  });

  it('keeps the great flash at full strength, and every number in range', () => {
    expect(light.flash).toBe(1);
    for (const key of ['shiverRate', 'rideRoll'] as const)
      expect(Number.isFinite(look[key])).toBe(true);
  });
});
