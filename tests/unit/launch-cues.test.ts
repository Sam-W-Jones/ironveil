import { describe, expect, it } from 'vitest';
import { defaultTuning, tuningSpec } from '../../src/config/tuning';
import { actAt, createAct, PASS_AT, RAIL_AT } from '../../src/launch/acting';
import { hazeLit, ringsAt } from '../../src/launch/barrel';
import { mix } from '../../src/launch/curve';
import { effectsOf } from '../../src/launch/effects';
import { shakeAt } from '../../src/launch/shake';
import type { Stance } from '../../src/launch/stance';
import { flowAt } from '../../src/launch/tempo';
import {
  cuesOf,
  FALL,
  NEARS,
  RINGS,
  ringsLit,
  SHOTS,
  shotAt,
  stillAt,
  STILLS,
} from '../../src/launch/timeline';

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
    expect(shotAt(cues.end + 1000, cues)).toBe('under');
  });

  it('come in the order the story has', () => {
    const { touch, lockLeft, lockRight, hand, eyes, vent, doors, rings, hush, fire } = cues;
    const { muzzle, tip, burn, cloud, clear, brake, end } = cues;
    const all = [touch, lockLeft, lockRight, hand, eyes, vent, doors, rings[0], hush, fire];
    all.push(muzzle, tip, burn, cloud, clear, brake, end);
    expect(all).toEqual([...all].sort((a, b) => a - b));
    expect(new Set(all).size).toBe(all.length);
  });

  it('give the eye time: no look is shorter than 1.2 seconds, but for the breath and the pass', () => {
    // Those two are one blow with the shot between them. However long the words are.
    for (const words of [0, 5000, 14000]) {
      const { shots } = cuesOf(words, time);
      for (const name of SHOTS) {
        if (name === 'hold' || name === 'pass') continue;
        expect(shots[name].to - shots[name].from, name).toBeGreaterThanOrEqual(1200);
      }
    }
  });

  it('take six to seven and a half seconds for the fall, each part of it on the beat or halfway', () => {
    const long = cues.end - cues.shots[FALL[0]].from;
    expect(long).toBeGreaterThanOrEqual(6000);
    expect(long).toBeLessThanOrEqual(7500);
    for (const name of ['tip', 'burn', 'cloud', 'clear', 'brake', 'end'] as const)
      expect(whole(beats(cues[name]) * 2), name).toBe(true);
  });

  it('wait with the rails for the words, however long they are, and by whole beats: the last may run on a little, and no further than the brace', () => {
    const short = cuesOf(0, time);
    const on = time.wordsOn * time.beatMs;
    expect(on).toBeLessThan(short.fire - short.shots.rails.from);
    for (const end of [0, 4000, 9000, 15000, 24000]) {
      const now = cuesOf(end, time);
      expect(now.shots.rails.from).toBeGreaterThanOrEqual(end - on);
      expect(whole((now.shots.rails.from - short.shots.rails.from) / now.beat)).toBe(true);
      // Only what is under the words grows: the rest is as long as ever.
      expect(now.end - now.shots.rails.from).toBeCloseTo(short.end - short.shots.rails.from);
      // And no longer than it must.
      const most = Math.max(short.shots.rails.from, end - on + now.beat);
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
    expect(stillAt(100, cues)).toEqual(stillAt(cues.shots.clamps.from, cues));
  });
});

describe('the rings', () => {
  const look = tuning.launchLight;
  const lit = (ms: number, dead = -1) => ringsAt(new Float32Array(RINGS), ms, cues, dead, look);

  it('are dark, then lit for good from when each catches', () => {
    expect([...lit(0)].every((ring) => ring === 0)).toBe(true);
    const some = lit(cues.rings[6] + 1);
    expect(some[5]).toBeGreaterThan(0.9);
    expect(some[8]).toBeCloseTo(tuning.launchLight.ringIdle);
    expect([...lit(cues.fire - 1)].every((ring) => ring >= 0.99)).toBe(true);
  });

  it('show that there is a barrel from when the doors part: they are a little awake', () => {
    for (const ring of lit(cues.shots.rails.from - 1)) {
      expect(ring).toBeGreaterThan(0.03);
      expect(ring).toBeLessThan(0.2);
    }
  });

  it('leave one dark when they are told to, and light those beside it', () => {
    const now = lit(cues.fire - 1, 5);
    expect(now[5]).toBe(0);
    expect(now[4]).toBeGreaterThan(0.9);
    expect(now[6]).toBeGreaterThan(0.9);
  });

  it('light the haze in the barrel as they catch: it is faint before them, and never dims again', () => {
    expect(hazeLit(lit(cues.rings[0] - 1))).toBeLessThan(0.3);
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
    expect(at(cues.vent).thrust).toBeLessThan(0.1);
    expect(at(cues.vent + 60).thrust).toBeGreaterThan(0.9);
  });

  it('sinks into the brace while the rings light, and stays there until it is fired', () => {
    expect(at(cues.shots.rails.from).stance.down).toBeLessThan(0.3);
    expect(at(cues.shots.hold.from).stance.down).toBeGreaterThan(2);
    // The charge draws it back a little against its stop, and never lets go: it is not held still.
    const drawn = Array.from({ length: 20 }, (_, i) => at(mix(cues.shots.brace.from, cues.fire - 1, i / 19)).z); // prettier-ignore
    drawn.slice(1).forEach((z, i) => expect(z).toBeLessThanOrEqual(drawn[i]!));
    expect(drawn.at(-1)).toBeGreaterThan(-1);
    expect(drawn.at(-1)).toBeLessThan(-0.4);
  });

  it('is in sight for half a second before it goes by the camera in the barrel, and faster each moment', () => {
    const far = (ms: number) => at(cues.fire + ms).z;
    expect(far(500)).toBeLessThan(RAIL_AT);
    expect(far(700)).toBeGreaterThan(RAIL_AT);
    expect(cues.shots.pass.to - cues.fire).toBeGreaterThan(700);
    expect(far(300) - far(150)).toBeGreaterThan(far(150));
  });

  it('falls with its fire out, over on to its face, and turns its feet under it before it brakes', () => {
    expect(at(cues.tip - cues.beat * 1.6).thrust).toBeGreaterThan(0.9);
    for (const ms of [cues.tip + cues.beat, cues.burn, cues.cloud, cues.clear])
      expect(at(ms).thrust).toBe(0);
    // Half a turn is a whole one from standing on its feet to standing on its head.
    const { over, air } = cues.shots;
    expect(at(over.from).pitch).toBeLessThan(1.1);
    for (const ms of [over.to, cues.burn, cues.cloud, air.to])
      expect(at(ms).pitch).toBeGreaterThan(1.6);
    expect(Math.abs(at(cues.brake).pitch)).toBeLessThan(0.15);
    expect(at(cues.brake + cues.beat).thrust).toBeGreaterThan(1.1);
  });

  it('burns in the air above the cloud, and nowhere else', () => {
    expect(at(cues.burn).heat).toBe(0);
    expect(at(cues.cloud).heat).toBeCloseTo(1);
    for (const ms of [cues.tip, cues.clear, cues.brake, cues.end]) expect(at(ms).heat).toBe(0);
  });

  it('is never held still in the fall, and never snaps: every joint of it moves a little all the time', () => {
    // Without the trembling, which would hide both.
    const joints = Object.keys(at(0).stance) as (keyof Stance)[];
    const FRAME = 1000 / 60;
    for (const side of [1, -1] as const) {
      const act = (ms: number) =>
        structuredClone(actAt(createAct(), ms, flowAt(ms, cues), cues, side, true));
      let last = act(cues.shots.out.from + cues.beat * 1.5);
      for (let ms = cues.shots.out.from + cues.beat * 1.5 + FRAME; ms < cues.end; ms += FRAME) {
        const now = act(ms);
        const moved = joints.map((key) => Math.abs(now.stance[key] - last.stance[key]));
        const turned = (['pitch', 'roll', 'spin'] as const).map((key) =>
          Math.abs(now[key] - last[key]),
        );
        const when = `${Math.round(ms)} ms`;
        // In degrees, and in radians: a whole mech cannot be turned at more than two turns in three seconds.
        expect(Math.max(...moved), when).toBeLessThan(8);
        expect(Math.max(...turned), when).toBeLessThan(0.07);
        expect(Math.max(...moved, ...turned), when).toBeGreaterThan(0.004);
        last = now;
      }
    }
  });

  it('comes head first at the camera outside, is by it on a beat, and climbs from there', () => {
    const { muzzle, by, beat } = cues;
    expect((by - muzzle) / beat).toBe(NEARS);
    expect(at(muzzle + beat * 0.5).pitch).toBeGreaterThan(1);
    expect(at(muzzle + beat * 0.5)).toMatchObject({ y: 0 });
    expect(at(by - beat * 0.5).z).toBeLessThan(PASS_AT);
    expect(at(by + beat * 0.2).z).toBeGreaterThan(PASS_AT);
    expect(at(by + beat * 0.9).y).toBeGreaterThan(at(by + beat * 0.3).y);
  });

  it('rolls off its line and back to it with its fire out, the other way round for a camera on the other side', () => {
    const { over, air } = cues.shots;
    const all = (side: 1 | -1) =>
      Array.from({ length: 200 }, (_, i) => over.from + ((air.to - over.from) * i) / 200).map(
        (ms) => actAt(createAct(), ms, ms, cues, side),
      );
    const rolls = (side: 1 | -1) => all(side).map(({ roll }) => roll);
    const left = rolls(1);
    expect(Math.max(...left)).toBeGreaterThan(0.08);
    expect(Math.min(...left)).toBeLessThan(-0.08);
    rolls(-1).forEach((roll, i) => expect(roll).toBeCloseTo(-left[i]!, 9));
    // A burn that came and went at its feet would read as a fault.
    for (const { thrust } of all(1)) expect(thrust).toBe(0);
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
    expect(most(cues.lockLeft)).toBeGreaterThan(most(cues.hand));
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
});
