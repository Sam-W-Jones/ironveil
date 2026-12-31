import { describe, expect, it } from 'vitest';
import { defaultTuning, tuning, type Tuning } from '../../src/config/tuning';
import { createBodyMotion } from '../../src/models/bodyMotion';
import { createMotion, SIDES, type Motion } from '../../src/models/motion';
import { applySettings } from '../../src/save/applySettings';
import { createCauses, type Causes } from '../../src/stage/bodyCauses';
import { Bodywork } from '../../src/stage/bodywork';
import type { Carriage } from '../../src/stage/dashPoses';
import { turnBetween } from '../../src/stage/footwork';

/** A whole body in motion (plan, Phase 11, 6): what each cause does to it, and in what order. Its legs face ahead here, along +z. */

const RADIANS = Math.PI / 180;

interface Body {
  readonly motion: Motion;
  readonly causes: Causes;
  readonly work: Bodywork;
  /** Plays on for `seconds`, and looks at every frame. */
  play(seconds: number, seen?: (at: number) => void): void;
}

function body({ fps = 60, look = tuning as Tuning, carriage = 'lunge' as Carriage } = {}): Body {
  const [work, motion, causes] = [new Bodywork(), createMotion(), createCauses()];
  causes.carriage = carriage;
  causes.dashTime = 0.2;
  work.settle(0);
  const play = (seconds: number, seen?: (at: number) => void): void => {
    for (let i = 0; i < Math.round(seconds * fps); i++) {
      causes.dt = 1 / fps;
      causes.time += causes.dt;
      if (causes.dash !== null) causes.dash += causes.dt;
      work.step(causes, look);
      // What the legs and the thrusters write for themselves each frame.
      Object.assign(motion, { leanForward: 0, leanSide: 0, twist: work.faces });
      work.write(motion, 0, causes, look);
      causes.shot.left = causes.shot.right = causes.hitX = causes.hitZ = 0;
      seen?.((i + 1) / fps);
    }
  };
  return { work, motion, causes, play };
}

/** The numbers of a body's pose, in a row. */
const numbers = ({ motion }: Body): number[] => {
  const { arms, stands, ...own } = motion.body;
  const held = [...Object.values(arms), ...Object.values(stands)];
  return [...Object.values(own), ...held.flatMap((each) => Object.values(each) as number[])];
};

describe('a body in motion', () => {
  it('moves in the first frame after a key, and leans its whole length into the way it goes', () => {
    const it = body();
    it.play(0.5);
    it.causes.wayZ = 1;
    it.play(1 / 60);
    expect(it.motion.body.tipForward).toBeGreaterThan(4 * RADIANS);
    it.play(1.5);
    expect(it.motion.body.tipForward).toBeGreaterThan(18 * RADIANS);
    expect(Math.abs(it.motion.body.tipSide)).toBeLessThan(RADIANS);
  });

  it('all but lies down to turn back, and brakes with its legs ahead of it', () => {
    const it = body();
    it.causes.wayZ = 1;
    it.play(1);
    it.causes.wayZ = -1;
    let most = 0;
    it.play(0.4, () => (most = Math.min(most, it.motion.body.tipForward)));
    expect(most).toBeLessThan(-50 * RADIANS);
    it.play(1);
    it.causes.wayZ = 0;
    let legs = 0;
    it.play(0.4, () => {
      // Behind the line of its body is ahead of one that goes backward.
      legs = Math.min(legs, it.motion.flight.legs.left.throwAhead - it.motion.body.tipForward);
    });
    expect(legs).toBeLessThan(-25 * RADIANS);
  });

  it('lies back less from what it aims at than it leans toward it', () => {
    const leans = (wayZ: number): number => {
      const it = body();
      it.causes.wayZ = wayZ;
      it.play(2);
      return it.motion.body.tipForward;
    };
    expect(leans(-1)).toBeLessThan(-6 * RADIANS);
    expect(-leans(-1)).toBeLessThan(leans(1) * 0.6);
  });

  it('turns its eyes to a new aim first, then its chest, then its guns, which go past it', () => {
    const it = body();
    Object.assign(it.causes.holds, { left: true, right: true });
    it.play(0.5);
    it.causes.aim = Math.PI / 2;
    const half = { eyes: 0, chest: 0, guns: 0 };
    let past = 0;
    it.play(1.5, (at) => {
      const { motion } = it;
      const chest = motion.twist;
      const eyes = chest + motion.body.round + motion.look;
      const guns = chest + motion.body.arms.right.turn;
      for (const [name, turn] of Object.entries({ eyes, chest, guns }))
        if (turn > Math.PI / 4) half[name as keyof typeof half] ||= at;
      past = Math.max(past, guns - Math.PI / 2);
    });
    expect(half.eyes).toBeGreaterThan(0);
    expect(half.eyes).toBeLessThan(half.chest);
    expect(half.chest).toBeLessThan(half.guns);
    expect(past).toBeGreaterThan(5 * RADIANS);
    expect(past).toBeLessThan(45 * RADIANS);
  });

  it('comes round the short way, however often its aim has gone round', () => {
    const it = body();
    let was = 0;
    for (let i = 0; i < 80; i++) {
      it.causes.aim = ((i * 0.5 + Math.PI) % (Math.PI * 2)) - Math.PI;
      it.play(0.1, () => {
        expect(Math.abs(turnBetween(was, it.motion.twist))).toBeLessThan(0.3);
        was = it.motion.twist;
      });
    }
  });

  it('is thrown back by a shot as hard as the gun is heavy, and pushed by a fast one without a shiver', () => {
    const back = (hard: number): number => {
      const it = body();
      it.play(0.5);
      it.causes.shot.right = hard;
      let most = 0;
      it.play(0.5, () => (most = Math.min(most, it.motion.body.bendForward)));
      return -most;
    };
    expect(back(1)).toBeGreaterThan(10 * RADIANS);
    expect(back(0.3)).toBeGreaterThan(2 * RADIANS);
    expect(back(1)).toBeGreaterThan(back(0.3) * 2);

    const it = body();
    let [least, most] = [Infinity, -Infinity];
    for (let i = 0; i < 90; i++) {
      it.causes.shot.left = it.causes.shot.right = 0.5;
      it.play(2 / 60, () => {
        if (i < 45) return;
        const lean = it.motion.body.tipForward + it.motion.body.bendForward;
        [least, most] = [Math.min(least, lean), Math.max(most, lean)];
      });
    }
    expect(most).toBeLessThan(-2 * RADIANS);
    expect(most - least).toBeLessThan(1.5 * RADIANS);
  });

  it('is thrown away from a hit, and no further by twenty in a second', () => {
    const it = body();
    it.play(0.5);
    it.causes.hitX = 1;
    let most = 0;
    const lean = (): number => it.motion.body.tipSide + it.motion.body.bendSide;
    it.play(0.4, () => (most = Math.max(most, lean())));
    expect(most).toBeGreaterThan(8 * RADIANS);
    let often = 0;
    for (let i = 0; i < 20; i++) {
      it.causes.hitX = 1;
      it.play(0.05, () => (often = Math.max(often, lean())));
    }
    expect(often).toBeLessThan(most * 1.2);
  });

  it('gives way to a hit in the frame it lands, and gets up again slowly', () => {
    const it = body();
    it.play(0.5);
    it.causes.hitX = 1;
    const lean = (): number => it.motion.body.tipSide + it.motion.body.bendSide;
    const seen: number[] = [];
    it.play(0.5, () => seen.push(lean()));
    const most = Math.max(...seen);
    expect(seen[0]).toBeGreaterThan(most * 0.45);
    expect(seen.indexOf(most)).toBeLessThan(10);
  });

  it('bends the elbow of an arm with nothing in it, and keeps its hand clear of the thigh', () => {
    const it = body();
    it.causes.holds.left = true;
    it.causes.wayZ = 1;
    let [bend, out] = [0, 1];
    it.play(1.5, () => {
      const { left, right } = it.motion.body.arms;
      bend = Math.max(bend, right.bend);
      out = Math.min(out, right.out);
      expect(left.bend).toBe(0);
    });
    expect(bend).toBeGreaterThan(15 * RADIANS);
    expect(out).toBeGreaterThan(10 * RADIANS);
  });

  it.each(['leap', 'shove', 'lurch'] as const)('never bows to the floor as it brakes: %s', (on) => {
    const it = body({ carriage: on });
    it.causes.wayZ = 1;
    it.play(1);
    Object.assign(it.causes, { dash: 0, dashX: 0, dashZ: 1 });
    it.play(0.2);
    Object.assign(it.causes, { dash: null, wayZ: 0 });
    it.play(1, () => expect(Math.abs(it.motion.body.bendForward)).toBeLessThan(35 * RADIANS));
  });

  it('looks the same at 30, 60 and 144 frames a second, and holds together at 3', () => {
    const at = (fps: number): number[] => {
      const it = body({ fps });
      it.causes.wayZ = 1;
      it.play(1);
      Object.assign(it.causes, { wayZ: 0, wayX: 1, aim: 1 });
      it.play(1 / 3);
      return numbers(it);
    };
    const usual = at(60);
    at(30).forEach((value, i) => expect(value).toBeCloseTo(usual[i], 6));
    at(144).forEach((value, i) => expect(Math.abs(value - usual[i])).toBeLessThan(0.03));
    for (const value of at(3)) expect(Math.abs(value)).toBeLessThan(Math.PI);
  });

  it('stands still while the game waits, and lets go of everything when it is set down', () => {
    const it = body();
    const { work, motion, causes } = it;
    causes.wayZ = 1;
    it.play(0.1);
    const was = numbers(it);
    expect(was.some((value) => Math.abs(value) > 0.2)).toBe(true);
    for (let i = 0; i < 10; i++) work.step({ ...causes, dt: 0, wayX: -1, hitX: 1 }, tuning);
    Object.assign(motion, { leanForward: 0, leanSide: 0 });
    work.write(motion, 0, causes, tuning);
    expect(numbers(it)).toEqual(was);

    work.settle(0);
    Object.assign(motion, { leanForward: 0, leanSide: 0, twist: 0 });
    work.write(motion, 0, createCauses(), tuning);
    const { arms, stands, ...own } = motion.body;
    const { arms: atRest, stands: asBuilt, ...still } = createBodyMotion();
    expect(stands).toEqual(asBuilt);
    for (const [name, value] of Object.entries(still))
      expect(own[name as keyof typeof own], name).toBeCloseTo(value, 9);
    for (const side of SIDES)
      expect(arms[side]).toMatchObject({ ahead: 0, turn: 0, hold: atRest[side].hold });
  });

  it('breathes, shifts its weight and looks about once it has nothing to do', () => {
    const it = body();
    let [side, look] = [0, 0];
    it.play(0.3, () => (look = Math.max(look, Math.abs(it.motion.look))));
    expect(look).toBeLessThan(RADIANS);
    it.play(12, () => {
      side = Math.max(side, Math.abs(it.motion.body.tipSide));
      look = Math.max(look, Math.abs(it.motion.look));
    });
    expect(side).toBeGreaterThan(4 * RADIANS);
    expect(look).toBeGreaterThan(20 * RADIANS);
  });
});

describe('a dash', () => {
  const dash = (carriage: Carriage, look: Tuning = tuning): Body => {
    const it = body({ carriage, look });
    it.causes.wayZ = 1;
    it.play(0.5);
    Object.assign(it.causes, { dash: 0, dashX: 0, dashZ: 1 });
    return it;
  };

  it('has a pose of its own for each kind of legs', () => {
    const halfway = (carriage: Carriage): Body => {
      const it = dash(carriage);
      it.play(0.1);
      return it;
    };
    const lunge = halfway('lunge');
    expect(lunge.motion.body.tipForward).toBeGreaterThan(50 * RADIANS);
    const { left, right } = lunge.motion.flight.legs;
    expect(Math.max(left.tuck, right.tuck)).toBeGreaterThan(0.8);
    expect(Math.min(left.tuck, right.tuck)).toBeLessThan(-0.8);
    expect(halfway('spin').motion.body.spin).toBeGreaterThan(1);
    expect(halfway('slip').motion.body.width).toBeLessThan(0.4);
    expect(halfway('leap').motion.body.shiftY).toBeGreaterThan(2);
    expect(halfway('shove').motion.body.strideBack).toBeGreaterThan(1);
    expect(halfway('shove').motion.body.shiftY).toBeLessThan(0);
    const carve = dash('carve');
    let [least, most] = [0, 0];
    carve.play(0.2, () => {
      least = Math.min(least, carve.motion.body.tipSide);
      most = Math.max(most, carve.motion.body.tipSide);
    });
    expect(most - least).toBeGreaterThan(45 * RADIANS);
    const lurch = dash('lurch');
    lurch.play(0.08);
    expect(lurch.motion.body.hullForward).toBeGreaterThan(5 * RADIANS);
    lurch.play(0.15);
    expect(lurch.motion.body.hullForward).toBeLessThan(-5 * RADIANS);
  });

  it('carries the feet of one that leaps or shoves, and lets the others step', () => {
    for (const [carriage, carried] of [
      ['leap', 1],
      ['shove', 1],
      ['lurch', 0],
    ] as const) {
      const it = dash(carriage);
      it.play(0.1);
      expect(it.motion.body.carried, carriage).toBe(carried);
      it.causes.dash = null;
      it.play(0.1);
      expect(it.motion.body.carried, carriage).toBe(0);
    }
  });

  it('ends with a brake: it is thrown back, and its thrusters are told to push against it', () => {
    const [work, causes] = [new Bodywork(), createCauses()];
    work.settle(0);
    Object.assign(causes, { dt: 1 / 60, dash: 0.1, dashTime: 0.2, dashZ: 1, wayZ: 1 });
    work.step(causes, tuning);
    expect(work.brakeZ).toBe(0);
    causes.dash = 0.21;
    work.step(causes, tuning);
    expect(work.brakeZ).toBeLessThan(-1);
    causes.dash = 0.22;
    work.step(causes, tuning);
    expect(work.brakeZ).toBe(0);
  });

  it('with shaking switched off, neither spins nor folds, and sways far less', () => {
    const calm = defaultTuning();
    applySettings({ shake: false }, calm);
    const spin = dash('spin', calm);
    spin.play(0.1);
    expect(spin.motion.body.spin).toBe(0);
    const slip = dash('slip', calm);
    slip.play(0.1);
    expect(slip.motion.body.width).toBe(1);
    const lunge = dash('lunge', calm);
    lunge.play(0.1);
    expect(lunge.motion.body.tipForward).toBeLessThan(25 * RADIANS);
    applySettings({ shake: true }, calm);
    expect(calm.body).toEqual(defaultTuning().body);
  });
});
