import { describe, expect, it } from 'vitest';
import { defaultTuning, tuningSpec } from '../../src/config/tuning';
import { actAt, createAct, PASS_AT } from '../../src/launch/acting';
import { hazeLit, ringsAt } from '../../src/launch/barrel';
import { effectsOf } from '../../src/launch/effects';
import { scoreOf } from '../../src/launch/score';
import { shakeAt } from '../../src/launch/shake';
import { mirrored, POSED } from '../../src/launch/stance';
import { flowAt } from '../../src/launch/tempo';
import { cuesOf, RINGS, ringsLit, SHOTS, shotAt, stillAt, STILLS } from '../../src/launch/timeline';

const tuning = defaultTuning();
const time = tuning.launch;
const cues = cuesOf(5000, time);
const beats = (ms: number) => ms / cues.beat;
const whole = (n: number) => Math.abs(n - Math.round(n)) < 1e-6;

describe('the times of a launch', () => {
  it('give every shot its own stretch, one after another, each on the beat or halfway', () => {
    let at = 0;
    for (const name of SHOTS) {
      expect(cues.shots[name].from, name).toBeCloseTo(at);
      expect(cues.shots[name].to, name).toBeGreaterThan(at);
      expect(whole(beats(at) * 2), name).toBe(true);
      expect(shotAt((at + cues.shots[name].to) / 2, cues)).toBe(name);
      at = cues.shots[name].to;
    }
    expect(cues.end).toBe(at);
    expect(shotAt(cues.end + 1000, cues)).toBe('dive');
  });

  it('come in the order the story has', () => {
    const { touch, lockLeft, lockRight, eyes, hand, vent, doors, rings, hush, fire } = cues;
    const { muzzle, open, dive, end } = cues;
    const all = [touch, lockLeft, lockRight, eyes, hand, vent, doors, rings[0], hush, fire];
    all.push(muzzle, open, dive, end);
    expect(all).toEqual([...all].sort((a, b) => a - b));
    expect(new Set(all).size).toBe(all.length);
  });

  it('wait with the rails until the last of the words, however long they are, and by whole beats', () => {
    const short = cuesOf(0, time);
    for (const end of [0, 4000, 9000, 15000, 24000]) {
      const now = cuesOf(end, time);
      expect(now.shots.rails.from).toBeGreaterThanOrEqual(end);
      expect(whole((now.shots.rails.from - short.shots.rails.from) / now.beat)).toBe(true);
      // Only what is under the words grows: the rest is as long as ever.
      expect(now.end - now.shots.rails.from).toBeCloseTo(short.end - short.shots.rails.from);
      // And no longer than it must.
      const most = Math.max(short.shots.rails.from, end + now.beat);
      expect(now.shots.rails.from).toBeLessThanOrEqual(most);
    }
  });

  it('light the rings one after another, faster and faster, the last as everything holds', () => {
    expect(cues.rings).toHaveLength(RINGS);
    const waits = cues.rings.slice(1).map((at, i) => at - cues.rings[i]);
    waits.forEach((wait, i) => {
      expect(wait).toBeGreaterThan(0);
      if (i > 0) expect(wait).toBeLessThanOrEqual(waits[i - 1] + 1e-6);
    });
    expect(cues.rings[0]).toBe(cues.shots.rails.from);
    expect(cues.rings.at(-1)).toBeCloseTo(cues.hush);
    expect(ringsLit(cues.rings[0] - 1, cues)).toBe(0);
    expect(Math.floor(ringsLit(cues.rings[4] + 1, cues))).toBe(5);
  });

  it('run slowly in the held moments, and never backward', () => {
    let last = flowAt(0, cues);
    for (let ms = 10; ms <= cues.end; ms += 10) {
      const now = flowAt(ms, cues);
      expect(now).toBeGreaterThan(last);
      last = now;
    }
    expect(flowAt(cues.fire, cues) - flowAt(cues.fire - 100, cues)).toBeLessThan(10);
    expect(flowAt(cues.hush, cues)).toBeCloseTo(cues.hush);
  });

  it('are told in still pictures to one who asked for less motion, each up for a while', () => {
    const seen: string[] = [];
    for (let ms = 0; ms < cues.end; ms += 50) {
      const { name } = stillAt(ms, cues);
      if (seen.at(-1) !== name) seen.push(name);
    }
    expect(seen).toEqual([...STILLS]);
    // The picture is the same for as long as it is up.
    expect(stillAt(100, cues)).toEqual(stillAt(cues.shots.lockLeft.from, cues));
  });
});

describe('the rings', () => {
  const look = tuning.launchLight;
  const lit = (ms: number, dead = -1) => ringsAt(new Float32Array(RINGS), ms, cues, dead, look);

  it('are dark, then lit for good from when each catches', () => {
    expect([...lit(0)].every((ring) => ring === 0)).toBe(true);
    const some = lit(cues.rings[6] + 1);
    expect(some[5]).toBeGreaterThan(0.9);
    expect(some[8]).toBe(0);
    expect([...lit(cues.fire - 1)].every((ring) => ring >= 0.99)).toBe(true);
  });

  it('leave one dark when they are told to, and light those beside it', () => {
    const now = lit(cues.fire - 1, 5);
    expect(now[5]).toBe(0);
    expect(now[4]).toBeGreaterThan(0.9);
    expect(now[6]).toBeGreaterThan(0.9);
  });

  it('light the haze in the barrel as they catch: it is dark before them, and never dims again', () => {
    expect(hazeLit(lit(cues.rings[0] - 1))).toBe(0);
    let haze = 0;
    for (let ms = cues.rings[0]; ms < cues.fire; ms += 1000 / 60) {
      const now = hazeLit(lit(ms));
      expect(now).toBeGreaterThanOrEqual(haze);
      haze = now;
    }
    expect(haze).toBe(1);
  });
});

describe('its bright moments', () => {
  it('are never more than three in a second, however short the beat is made', () => {
    // On the ride a bright ring goes by with every beat, so the beat is what holds them apart.
    expect(1000 / tuningSpec.launch.beatMs.min).toBeLessThanOrEqual(3);
  });

  it('are calmer for one who switched flashes off: no ring flares as it catches', () => {
    const caught = cues.rings[6] + 40;
    const calm = { ...tuning.launchLight, flash: 0 };
    const ring = (look: typeof calm) =>
      ringsAt(new Float32Array(RINGS), caught, cues, -1, look)[6]!;
    expect(ring(tuning.launchLight)).toBeGreaterThan(1.2);
    expect(ring(calm)).toBeCloseTo(1);
  });
});

describe('what the mech does', () => {
  const at = (ms: number, still = false) =>
    structuredClone(actAt(createAct(), ms, flowAt(ms, cues), cues, 1, still));

  it('is lowered to the sled, clamped on one side and then the other, and wakes', () => {
    expect(at(0).y).toBeGreaterThan(8);
    expect(at(cues.touch).y).toBeCloseTo(0);
    expect(at(cues.lockLeft)).toMatchObject({ left: 1, right: 0, eyes: 0 });
    expect(at(cues.lockRight)).toMatchObject({ left: 1, right: 1 });
    expect(at(cues.shots.eyes.to).eyes).toBe(1);
    expect(at(cues.shots.doors.from).thrust).toBeGreaterThan(0);
  });

  it('sinks into the brace while the rings light, and stays there until it is fired', () => {
    expect(at(cues.shots.rails.from).stance.down).toBeLessThan(0.3);
    expect(at(cues.shots.hold.from).stance.down).toBeGreaterThan(2);
    expect(at(cues.fire - 1).z).toBe(0);
  });

  it('is gone past the camera in a fifth of a second, and faster each moment', () => {
    const far = (ms: number) => at(cues.fire + ms).z;
    expect(far(200)).toBeGreaterThan(60);
    expect(far(100) - far(50)).toBeGreaterThan(far(50));
  });

  it('has its wings open for the pose alone, and falls away from it', () => {
    expect(at(cues.muzzle + 100).wings).toBe(0);
    expect(at((cues.open + cues.dive) / 2).wings).toBeCloseTo(1, 1);
    expect(at(cues.end).wings).toBe(0);
    expect(at(cues.end - 1).y).toBeLessThan(-300);
  });

  it('comes head first at the camera outside, is by it in a beat, and climbs from there', () => {
    const { muzzle, beat } = cues;
    expect(at(muzzle + beat * 0.5).pitch).toBeGreaterThan(1);
    expect(at(muzzle + beat * 0.5)).toMatchObject({ y: 0 });
    expect(at(muzzle + beat * 0.5).z).toBeLessThan(PASS_AT);
    expect(at(muzzle + beat * 1.2).z).toBeGreaterThan(PASS_AT);
    expect(at(muzzle + beat * 1.9).y).toBeGreaterThan(at(muzzle + beat * 1.3).y);
  });

  it('strikes the same pose for a weapon on either side, as a mirror shows it', () => {
    const right = mirrored(POSED);
    expect(right).toMatchObject({ rightRaise: POSED.leftRaise, leftAhead: POSED.rightAhead });
    expect(right).toMatchObject({ turn: -POSED.turn, headNod: POSED.headNod, plant: POSED.plant });
    expect(mirrored(right)).toEqual(POSED);
  });

  it('does not tremble in a still picture', () => {
    const ms = cues.shots.brace.from + 100;
    const later = structuredClone(actAt(createAct(), ms, 99999, cues, 1, true));
    expect(at(ms, true)).toEqual(later);
    expect(at(ms).stance.chestNod).not.toBeCloseTo(at(ms, true).stance.chestNod, 3);
  });
});

describe('the shake', () => {
  const size = (ms: number, look = tuning.launchCamera) =>
    Math.hypot(...shakeAt(ms, ms / 1000, cues, look));

  it('comes with each blow, hardest with the shot, and hardly at all in the held breath', () => {
    const most = (from: number) =>
      Math.max(...Array.from({ length: 30 }, (_, i) => size(from + i * 8)));
    expect(most(cues.fire)).toBeGreaterThan(most(cues.lockLeft));
    expect(most(cues.lockLeft)).toBeGreaterThan(most(cues.shots.number.from));
    expect(size(cues.fire - 5)).toBeLessThan(most(cues.fire) / 3);
  });

  it('is none for one who turned the shake off', () => {
    expect(size(cues.fire + 30, { ...tuning.launchCamera, shake: 0 })).toBe(0);
  });
});

describe('the sound of it', () => {
  it('has a lock for each clamp, a ring for each ring, and a shot, each on its moment', () => {
    const list = effectsOf(cues, null);
    const when = (what: string) => list.filter((cue) => cue.what === what).map(({ at }) => at);
    expect(when('lock')).toEqual([cues.lockLeft, cues.lockRight]);
    expect(when('ring')).toEqual([...cues.rings]);
    expect(when('shot')).toEqual([cues.fire]);
    expect(when('hush')).toEqual([cues.hush]);
    expect(when('echo')).toEqual([]);
    expect(list.every(({ at, ms }) => at >= 0 && ms > 0)).toBe(true);
  });

  it('follows what is seen when one thing in it differs', () => {
    const count = (list: readonly { readonly what: string }[], what: string) =>
      list.filter((cue) => cue.what === what).length;
    expect(count(effectsOf(cues, 'second-sled'), 'echo')).toBe(2);
    expect(count(effectsOf(cues, 'doors-open'), 'doors')).toBe(0);
    expect(count(effectsOf(cues, 'ring-out', 4), 'ring')).toBe(RINGS - 1);
  });

  it('has music that climbs a note for each ring, stops for the breath, and is full on the shot', () => {
    const notes = scoreOf(cues);
    const run = notes.filter(({ voice }) => voice === 'run');
    expect(new Set(run.map(({ at }) => at)).size).toBe(RINGS - 1);
    const held = notes.filter(({ at }) => at > cues.hush + 1 && at < cues.fire - 1);
    expect(held).toEqual([]);
    const struck = notes.filter(({ at, voice }) => voice === 'chord' && at === cues.fire);
    expect(struck.length).toBeGreaterThanOrEqual(5);
    expect(notes.some(({ at, voice }) => voice === 'theme' && at === cues.open)).toBe(true);
    // Nothing is written past its end, but for what rings out.
    expect(notes.every(({ at }) => at >= 0 && at < cues.end)).toBe(true);
    const dark = scoreOf(cues, 4);
    expect(dark.some(({ voice, at }) => voice === 'run' && at === cues.rings[4])).toBe(false);
  });

  it('stays on the beat for any length of words', () => {
    for (const end of [0, 7300, 12100]) {
      const now = cuesOf(end, time);
      for (const { at, voice } of scoreOf(now)) {
        if (voice === 'run' || voice === 'low') continue;
        // The drums under the last of the rings go by halves of the time each group has, which is a whole beat.
        expect(whole((at / now.beat) * 4), `${voice} at ${at}`).toBe(true);
      }
    }
  });
});
