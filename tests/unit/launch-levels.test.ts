import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { Level } from '../../src/config/launchShotTuning';
import { launchShotSpec } from '../../src/config/launchShotTuning';
import { defaultTuning } from '../../src/config/tuning';
import { actAt, createAct } from '../../src/launch/acting';
import { LOOKS, type Air } from '../../src/launch/air';
import { outsideAir } from '../../src/launch/airOutside';
import { breath, featherAt } from '../../src/launch/flames';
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
const { beat, muzzle, open, dive, end } = cues;
const FRAME = 1000 / 60;
const LEVELS: readonly Level[] = [
  ...(['sun', 'fill', 'rim', 'earthshine', 'lamp', 'work', 'ring'] as const),
  ...(['windows', 'flames', 'glow', 'wings', 'shine'] as const),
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
    // The pose runs on into the dive with no cut in the light.
    for (const name of LEVELS)
      expect(Math.abs(level(name, dive - 0.01) - level(name, dive + 0.01))).toBeLessThan(0.01);
  });

  it('are shares of the full strengths, and leave everything else alone', () => {
    const ms = (open + dive) / 2;
    const now = levelled(tuning, 'pose', ms, cues);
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

  it('come up on each of the six quick looks once the lens has found it, and stay', () => {
    // At the quickest beat too: one flash is a rise and a fall, and three in a second are the most.
    for (const beatMs of [336, tuning.launch.beatMs]) {
      const quick = cuesOf(4000, { ...tuning.launch, beatMs });
      const lamp = (ms: number) =>
        levelAt(tuning, between(shotAt(ms, quick), ms, quick, tuning.launchLight), 'lamp');
      for (const shot of ['lockLeft', 'lockRight', 'eyes', 'hand', 'vent', 'number'] as const) {
        const { from, to } = quick.shots[shot];
        // The lens is thrown at it over the first quarter of the look.
        for (const ms of frames(from, from + (to - from) * 0.25))
          expect(lamp(ms)).toBeLessThanOrEqual(0.2);
        const look = frames(from, to).map(lamp);
        look.forEach((now, i) => expect(now).toBeGreaterThanOrEqual(look[i - 1] ?? 0));
        expect(lamp(from + (to - from) * 0.65)).toBe(1);
      }
      const times = Array.from({ length: Math.floor(quick.fire) }, (_, ms) => ms);
      const at = turns(times, times.map(lamp));
      at.forEach((ms, i) => expect(at[i + 6] ?? Infinity).toBeGreaterThan(ms + 1000));
    }
  });

  it('are up in the still pictures of one who asked for less motion', () => {
    for (const ms of frames(0, end)) {
      const still = stillAt(ms, cues);
      const { launchLight: light } = levelled(tuning, still.name, still.ms, cues);
      if (still.name === 'pose') expect(light.sun).toBe(tuning.launchLight.sun);
      else if (still.name !== 'out')
        expect(light.lamp).toBeGreaterThanOrEqual(tuning.launchLight.lamp * 0.7);
    }
  });

  it('hold the pose at full strength, steady from when it is struck until it turns', () => {
    for (const name of ['sun', 'fill', 'earthshine', 'flames', 'glow', 'wings'] as const) {
      expect(level(name, open + beat * 1.35), name).toBeGreaterThanOrEqual(1);
      for (const ms of frames(open + beat * 1.35, dive - beat * 0.4))
        expect(level(name, ms), name).toBe(level(name, open + beat * 1.35));
    }
  });

  it('put the ship in the dark before the camera whips across it', () => {
    // The camera holds still until 0.12 of a beat after the muzzle, and is quick by 0.3.
    for (const ms of frames(muzzle + beat * 0.25, cues.shots.pose.from)) {
      expect(level('sun', ms)).toBeLessThanOrEqual(0.05);
      expect(level('windows', ms)).toBeLessThanOrEqual(0.25);
    }
    expect(level('windows', muzzle)).toBe(1);
  });

  it('give the light to one long flame where the mech turns fast, not to its many jets', () => {
    for (const ms of [muzzle + beat, dive + beat * 0.8]) {
      expect(level('flames', ms)).toBeLessThanOrEqual(0.15);
      expect(level('plume', ms)).toBeGreaterThanOrEqual(1);
    }
    // And its armour comes up into the light only once it is still.
    expect(level('sun', open + beat * 0.5)).toBeLessThanOrEqual(0.25);
    expect(level('sun', dive + beat * 0.5)).toBeLessThanOrEqual(0.3);
  });

  it('dull its armour wherever it turns, so that no plate of a polished one flashes', () => {
    for (const ms of frames(muzzle, open + beat * 0.5)) expect(level('shine', ms)).toBe(0);
    for (const ms of frames(open + beat * 0.5, dive))
      expect(level('shine', ms)).toBeLessThanOrEqual(0.4);
    for (const ms of frames(dive + beat * 0.6, end)) expect(level('shine', ms)).toBe(0);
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
    for (const ms of frames(muzzle + beat * 0.5, cues.shots.pose.from)) expect(glows(ms)).toBe(0);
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

  it('open each feather of a wing beside its own place, not across those of the others', () => {
    for (let i = 0; i < 5; i++) {
      const place = featherAt(i / 4, 1, look);
      const gap = featherAt(1, 1, look) - featherAt(0.75, 1, look);
      expect(place - featherAt(i / 4, 0, look)).toBeLessThan(gap);
      // It goes past its mark in length alone.
      expect(featherAt(i / 4, 1.2, look)).toBe(place);
    }
  });
});

describe('the one long flame', () => {
  const size = { top: 10.1 } as Parameters<typeof plumeAt>[1]['size'];
  const at = (ms: number) => {
    const act = actAt(createAct(), ms, flowAt(ms, cues), cues);
    const plume = plumeAt(
      createPlume(),
      { shot: shotAt(ms, cues), ms, cues, act, size },
      tuning.launchFlame,
    );
    return plume;
  };

  it('burns on the way out and in the dive, never dims once lit, and leaves the pose to its wings', () => {
    let [glow, seen] = [0, 0];
    for (const ms of frames(muzzle, cues.shots.pose.from)) {
      const now = at(ms)?.glow ?? 0;
      expect(now).toBeGreaterThanOrEqual(glow);
      [glow, seen] = [now, seen + 1];
    }
    expect(seen).toBeGreaterThan(30);
    expect(glow).toBe(1);
    for (const ms of frames(cues.shots.pose.from + 1, dive)) expect(at(ms)).toBeNull();
  });

  it('lengthens as it dives, from a place that stays where it is', () => {
    let [long, wide] = [0, 1];
    const tails: Vector3[] = [];
    for (const ms of frames(dive + beat * 0.8, end)) {
      const plume = at(ms);
      if (!plume) throw new Error('no flame');
      expect(plume.way.length()).toBeGreaterThan(long);
      long = plume.way.length();
      // And it only narrows, as what falls away does.
      expect(plume.wide).toBeLessThan(wide);
      wide = plume.wide;
      tails.push(plume.at.clone().add(plume.way));
    }
    for (const tail of tails) expect(tail.distanceTo(tails[0])).toBeLessThan(2.5);
    expect(long).toBeGreaterThan(500);
  });
});
