import { describe, expect, it } from 'vitest';
import type { Level } from '../../src/config/launchShotTuning';
import { launchShotSpec } from '../../src/config/launchShotTuning';
import { defaultTuning } from '../../src/config/tuning';
import { actAt, createAct } from '../../src/launch/acting';
import { LOOKS, type Air } from '../../src/launch/air';
import { outsideAir } from '../../src/launch/airOutside';
import { aboveAt } from '../../src/launch/fall/path';
import { breath } from '../../src/launch/flames';
import { between, levelAt, levelled } from '../../src/launch/levels';
import { createPlume, plumeAt } from '../../src/launch/plume';
import { flowAt } from '../../src/launch/tempo';
import { cuesOf, shotAt, SHOTS, stillAt } from '../../src/launch/timeline';
import type { Weather } from '../../src/launch/weather';

// The light of each shot, held without a picture. A flicker is light that goes up and down
// more than three times a second: so each light may turn round only so often, and what turns
// often must be shallow.
const tuning = defaultTuning();
const cues = cuesOf(4000, tuning.launch);
const { beat, muzzle, tip, burn, cloud, brake, end } = cues;
const FRAME = 1000 / 60;
const LEVELS: readonly Level[] = [
  ...(['sun', 'fill', 'rim', 'earthshine', 'lamp', 'work', 'ring'] as const),
  ...(['windows', 'flames', 'glow', 'shine'] as const),
  ...(['plume', 'sparks', 'vapour', 'streaks', 'shutter'] as const),
];
const level = (name: Level, ms: number): number =>
  levelAt(tuning, between(shotAt(ms, cues), ms, cues, tuning.launchLight), name);
/** Takes any call to what is not there, and does nothing. */
const ANY: ProxyHandler<object> = {
  get: (target, name) => Reflect.get(target, name) ?? (() => undefined),
};
const frames = (from: number, to: number): number[] =>
  Array.from({ length: Math.floor((to - from) / FRAME) }, (_, i) => from + i * FRAME);

/** When a line of values turns back by a tenth of the most it could be, or more. */
function turns(times: readonly number[], values: readonly number[], least = 0.1): number[] {
  const found: number[] = [];
  let [low, high, way] = [values[0], values[0], 0];
  values.forEach((v, i) => {
    if (way >= 0 && v > high) high = v;
    if (way <= 0 && v < low) low = v;
    if (way >= 0 && high - v >= least) {
      if (way > 0) found.push(times[i]);
      [way, low] = [-1, v];
    } else if (way <= 0 && v - low >= least) {
      if (way < 0) found.push(times[i]);
      [way, high] = [1, v];
    }
  });
  return found;
}

describe('the levels of the light, by shot', () => {
  it('give every shot a part of its own, and blend only where one picture goes on', () => {
    for (const shot of SHOTS) {
      const { from, to } = cues.shots[shot];
      const now = between(shot, (from + to) / 2, cues, tuning.launchLight);
      expect(now.from in launchShotSpec && now.to in launchShotSpec).toBe(true);
    }
    // Out of the ship, over the edge and down through the air is one picture, with no cut in the light.
    for (const { from } of [cues.shots.over, cues.shots.air])
      for (const name of LEVELS)
        expect(Math.abs(level(name, from - 0.01) - level(name, from + 0.01))).toBeLessThan(0.01);
  });

  it('are shares of the full strengths, and leave everything else alone', () => {
    const ms = (tip + burn) / 2;
    const now = levelled(tuning, 'over', ms, cues);
    expect(now.launchLight.sun).toBeCloseTo(tuning.launchLight.sun * level('sun', ms));
    expect(now.launchLight.flash).toBe(tuning.launchLight.flash);
    expect(now.launch).toBe(tuning.launch);
    // The live tuning itself is not touched.
    expect(tuning).toEqual(defaultTuning());
  });

  it('never turn any light round more than three times in a second', () => {
    const times = frames(cues.shots.out.from, end);
    for (const name of LEVELS) {
      const at = turns(
        times,
        times.map((ms) => level(name, ms)),
      );
      at.forEach((ms, i) => expect(at[i + 3] ?? Infinity, name).toBeGreaterThan(ms + 1000));
    }
  });

  it('come up on each of the three close looks after its cut, and stay', () => {
    // At the quickest beat too: one flash is a rise and a fall, and three in a second are the most.
    for (const beatMs of [336, tuning.launch.beatMs]) {
      const quick = cuesOf(4000, { ...tuning.launch, beatMs });
      const lamp = (ms: number) =>
        levelAt(tuning, between(shotAt(ms, quick), ms, quick, tuning.launchLight), 'lamp');
      for (const shot of ['clamps', 'eyes', 'doors'] as const) {
        const { from, to } = quick.shots[shot];
        // The eye finds its place in the first tenth of the look.
        for (const ms of frames(from, from + (to - from) * 0.1))
          expect(lamp(ms)).toBeLessThanOrEqual(0.2);
        const look = frames(from, to).map(lamp);
        look.forEach((now, i) => expect(now).toBeGreaterThanOrEqual(look[i - 1] ?? 0));
        expect(lamp(from + (to - from) * 0.7)).toBe(look.at(-1));
        expect(look.at(-1)).toBeGreaterThanOrEqual(0.7);
      }
      const times = Array.from({ length: Math.floor(quick.fire) }, (_, ms) => ms);
      const at = turns(times, times.map(lamp));
      // They are so far apart now that no second has more than one of them in it.
      at.forEach((ms, i) => expect(at[i + 2] ?? Infinity).toBeGreaterThan(ms + 1000));
    }
  });

  it('are up in the still pictures of one who asked for less motion', () => {
    for (const ms of frames(0, end)) {
      const still = stillAt(ms, cues);
      const { launchLight: light } = levelled(tuning, still.name, still.ms, cues);
      if (still.name === 'over')
        expect(light.sun).toBeGreaterThanOrEqual(tuning.launchLight.sun * 0.45);
      else if (still.name === 'under')
        expect(light.fill).toBeGreaterThanOrEqual(tuning.launchLight.fill);
      else if (still.name !== 'out')
        expect(light.lamp).toBeGreaterThanOrEqual(tuning.launchLight.lamp * 0.7);
    }
  });

  it('hold steady from when it tips over until the air begins to burn', () => {
    for (const name of LEVELS)
      for (const ms of frames(tip, cues.shots.air.from))
        expect(level(name, ms), name).toBe(level(name, tip));
    expect(level('sun', tip)).toBeGreaterThanOrEqual(0.4);
  });

  it('put the ship in the dark before the camera whips across it', () => {
    // The camera holds still until 0.12 of a beat after the muzzle, and is quick by 0.3.
    for (const ms of frames(muzzle + beat * 0.25, muzzle + beat * 1.4)) {
      expect(level('sun', ms)).toBeLessThanOrEqual(0.05);
      expect(level('windows', ms)).toBeLessThanOrEqual(0.25);
    }
    // And there it stays: by the time the sun is back, the ship is behind the camera.
    for (const ms of frames(muzzle + beat * 1.4, end))
      expect(level('windows', ms)).toBeLessThanOrEqual(0.25);
    expect(level('windows', muzzle)).toBe(1);
  });

  it('give the light to one long flame where the mech turns fast, not to its many jets', () => {
    expect(level('flames', muzzle + beat)).toBeLessThanOrEqual(0.15);
    for (const ms of [muzzle + beat, brake + beat])
      expect(level('plume', ms)).toBeGreaterThanOrEqual(1);
    // And its armour comes up into the light only once it is clear of the lens; what burns has it to itself.
    expect(level('sun', muzzle + beat)).toBeLessThanOrEqual(0.25);
    expect(level('sun', cloud)).toBeLessThanOrEqual(0.2);
    for (const ms of frames(cues.shots.under.from, end)) expect(level('sun', ms)).toBe(0);
  });

  it('dull its armour wherever it turns, so that no plate of a polished one flashes', () => {
    for (const ms of frames(muzzle, cues.by + beat * 0.4)) expect(level('shine', ms)).toBe(0);
    for (const ms of frames(cues.by + beat * 0.4, burn + beat))
      expect(level('shine', ms)).toBeLessThanOrEqual(0.4);
    for (const ms of frames(burn + beat, end)) expect(level('shine', ms)).toBe(0);
    // It stands still in the ship, and there it is as polished as it is.
    expect(level('shine', cues.shots.stand.from + beat)).toBe(1);
  });
});

describe('the flash at the muzzle', () => {
  it('is spent before the camera turns, and does not cross the picture', () => {
    const size = { top: 10.1 } as Weather['size'];
    /** How bright the glows in the mouth are, all together. */
    const glows = (ms: number): number => {
      let bright = 0;
      const puff: Air['puff'] = (x, _y, _z, _r, how, share) => {
        if (x === 0 && (how === LOOKS.coldGlow || how === LOOKS.white)) bright += share;
      };
      const air = { puff, streak: () => undefined, spark: () => undefined };
      const act = actAt(createAct(), ms, flowAt(ms, cues), cues);
      const weather = { ms, cues, act, size, tuning, shot: 'out', dt: FRAME / 1000, side: 1 };
      outsideAir(new Proxy(air, ANY) as unknown as Air, weather as unknown as Weather);
      return bright;
    };
    expect(glows(muzzle + 40)).toBeGreaterThan(0.6);
    // The camera is quick by 0.6 of a beat after it.
    for (const ms of frames(muzzle + beat * 0.5, cues.shots.out.to)) expect(glows(ms)).toBe(0);
  });
});

describe('the launch flames', () => {
  const look = tuning.launchFlame;

  it('breathe under two times a second, or too shallowly to see', () => {
    expect(look.flickerHz < 2 || look.flicker < 0.02).toBe(true);
    expect(look.flicker).toBeLessThan(0.1);
    const times = frames(0, 5000);
    for (let i = 0; i < 18; i++) {
      const long = times.map((ms) => breath(ms / 1000, i, look));
      expect(Math.max(...long) - Math.min(...long)).toBeLessThanOrEqual(look.flicker * 2 + 1e-9);
      const at = turns(times, long, look.flicker);
      at.forEach((ms, j) => expect(at[j + 4] ?? Infinity).toBeGreaterThan(ms + 1000));
    }
  });
});

describe('the one long flame', () => {
  const size = { top: 10.1 } as Parameters<typeof plumeAt>[1]['size'];
  const at = (ms: number) => {
    const act = actAt(createAct(), ms, flowAt(ms, cues), cues);
    return plumeAt(
      createPlume(),
      { shot: shotAt(ms, cues), ms, cues, act, size },
      tuning.launchFlame,
    );
  };

  it('burns on the way out until the camera is behind it, and not again until it brakes', () => {
    const glow = (ms: number): number => at(ms)?.glow ?? 0;
    const lit = frames(muzzle, muzzle + beat * 1.5).map(glow);
    lit.forEach((now, i) => expect(now).toBeGreaterThanOrEqual(lit[i - 1] ?? 0));
    expect(lit.at(-1)).toBe(1);
    const out = frames(muzzle + beat * 1.5, cues.shots.out.to).map(glow);
    out.forEach((now, i) => expect(now).toBeLessThanOrEqual(out[i - 1] ?? 1));
    expect(out.at(-1)).toBeLessThan(0.02);
    for (const ms of frames(cues.shots.over.from, brake - 30)) expect(at(ms)).toBeNull();
  });

  it('burns down on the ground from under its feet, all of it at once, and never goes through', () => {
    for (const ms of frames(brake + beat * 0.6, end)) {
      const plume = at(ms);
      if (!plume) throw new Error('no flame');
      expect(plume.glow).toBeGreaterThan(0.99);
      expect(plume.way.y).toBeLessThan(0);
      expect(plume.at.y + plume.way.y).toBeGreaterThan(-aboveAt(ms, cues) - 2);
    }
  });
});
