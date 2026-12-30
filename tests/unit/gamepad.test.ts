import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import {
  Controllers,
  padAim,
  PadPicker,
  PadReader,
  stickOf,
  type PadLike,
} from '../../src/input/gamepad';

const { pad: tuning } = defaultTuning();
const MS = 1000 / 60;

/** A controller with these buttons down and the sticks here. */
const pad = (down: number[] = [], axes: number[] = [0, 0, 0, 0]): PadLike => ({
  axes,
  buttons: Array.from({ length: 17 }, (_, i) => ({
    pressed: down.includes(i),
    value: down.includes(i) ? 1 : 0,
  })),
  mapping: 'standard',
  connected: true,
  index: 0,
});

describe('a stick', () => {
  it('is still in its dead zone, and starts from nothing past it', () => {
    expect(stickOf(0.1, 0.1, tuning)).toEqual({ x: 0, y: 0 });
    expect(stickOf(tuning.deadZone + 0.01, 0, tuning).x).toBeLessThan(0.05);
    expect(stickOf(1, 0, tuning)).toEqual({ x: 1, y: 0 });
  });

  it('never asks for more than full speed on a diagonal', () => {
    const { x, y } = stickOf(1, 1, tuning);
    expect(Math.hypot(x, y)).toBeCloseTo(1, 9);
    expect(x).toBeCloseTo(y, 9);
  });

  it('is still when the browser gives nonsense', () => {
    expect(stickOf(Number.NaN, 0, tuning)).toEqual({ x: 0, y: 0 });
  });
});

describe('the buttons', () => {
  it('count once a press, however long they are held', () => {
    const reader = new PadReader();
    expect([...reader.read(pad([0]), MS, tuning).pressed]).toEqual(['south']);
    expect(reader.read(pad([0]), MS, tuning).pressed.size).toBe(0);
    reader.read(pad(), MS, tuning);
    expect(reader.read(pad([0]), MS, tuning).pressed.size).toBe(1);
  });

  it('fire for as long as a trigger is held, even one half pulled', () => {
    const half = pad();
    const buttons = [...half.buttons];
    buttons[7] = { pressed: false, value: 0.5 };
    const reader = new PadReader();
    expect(reader.read({ ...half, buttons }, MS, tuning).firing).toBe(true);
    expect(reader.read(half, MS, tuning)).toMatchObject({ firing: false, active: false });
  });

  it('held through a change of screen do nothing in the next', () => {
    const reader = new PadReader();
    reader.read(pad([0]), MS, tuning);
    reader.forget();
    expect(reader.read(pad([0]), MS, tuning).pressed.size).toBe(0);
    reader.read(pad(), MS, tuning);
    expect(reader.read(pad([0]), MS, tuning).pressed.size).toBe(1);
  });

  it('of a pad with fewer than usual are simply never down', () => {
    expect(new PadReader().read({ ...pad(), axes: [], buttons: [] }, MS, tuning).active).toBe(
      false,
    );
  });
});

describe('which controller is read', () => {
  const at = (index: number, down: number[] = [], more: Partial<PadLike> = {}): PadLike => ({
    ...pad(down),
    index,
    ...more,
  });
  /** The controller picked in each of these frames, one after the other. */
  const picked = (...frames: (PadLike | null)[][]) => {
    const picker = new PadPicker();
    return frames.map((pads) => picker.pick(pads, tuning)?.index ?? null);
  };
  const leaning = (index: number, by: number): PadLike => at(index, [], { axes: [by, 0, 0, 0] });

  it('is the first there is, then the one last touched', () => {
    expect(picked([], [null, at(1), at(2)])).toEqual([null, 1]);
    expect(picked([at(1), at(2)], [at(1), at(2, [0])], [at(1), at(2)])).toEqual([1, 2, 2]);
    // Both at once: the one in use keeps it.
    expect(picked([at(1), at(2)], [at(1, [0]), at(2, [0])])).toEqual([1, 1]);
  });

  it('gives way at the next press, also where something lies on the other one', () => {
    const lying = at(2, [7]);
    expect(picked([at(1), at(2)], [at(1), lying], [at(1), lying], [at(1, [9]), lying])).toEqual([
      1, 2, 2, 1,
    ]);
    // A worn stick that rests past the dead zone is not someone reaching for it.
    expect(tuning.deadZone).toBeLessThan(0.3);
    expect(picked([at(1), leaning(2, 0)], [at(1), leaning(2, 0.3)])).toEqual([1, 1]);
    expect(picked([at(1), leaning(2, 0)], [at(1), leaning(2, 0.8)])).toEqual([1, 2]);
  });

  it('is taken back by a new press, also with the rest still held', () => {
    // Walking and firing on the first as the second is knocked, then a dash.
    const fighting = [7];
    const knocked = [at(1, fighting), at(2, [0])];
    expect(
      picked([at(1), at(2)], [at(1, fighting), at(2)], knocked, [at(1, [7, 0]), at(2)]),
    ).toEqual([1, 1, 2, 1]);
  });

  it('is known to be lost, whether or not another is left', () => {
    const picker = new PadPicker();
    expect(picker.hasLost([])).toBe(false);
    picker.pick([at(0), at(1)], tuning);
    expect(picker.hasLost([at(0), at(1)])).toBe(false);
    expect(picker.hasLost([null, at(1)])).toBe(true);
    expect(picker.hasLost([at(0, [], { connected: false }), at(1)])).toBe(true);
    picker.pick([null, at(1)], tuning);
    expect(picker.hasLost([null, at(1)])).toBe(false);
  });

  it('hears a press on the one it was made on, whatever the other has down', () => {
    // The buttons that count as pressed in each frame, and whose they are.
    const pressed = (...frames: PadLike[][]) => {
      const controllers = new Controllers();
      const heard = (pads: PadLike[]) => [...(controllers.read(pads, MS, tuning)?.pressed ?? [])];
      return [[at(1), at(2)], ...frames].map(heard).slice(1);
    };
    const lying = at(2, [0]);
    // A dash on the first, while the second lies on that same button.
    expect(
      pressed(
        [at(1, [7]), at(2)],
        [at(1, [7]), lying],
        [at(1, [7]), lying],
        [at(1, [7, 0]), lying],
      ),
    ).toEqual([['rightTrigger'], ['south'], [], ['south']]);
    // What was held on the first all along is not pressed again as it takes over.
    expect(
      pressed(
        [at(1, [4]), at(2)],
        [at(1, [4]), lying],
        [at(1, [4]), at(2)],
        [at(1, [4, 1]), at(2)],
      ),
    ).toEqual([['leftBumper'], ['south'], [], ['east']]);
  });

  it('starts afresh with one just plugged in, whose first press only wakes it', () => {
    const controllers = new Controllers();
    const read = (...pads: PadLike[]) => controllers.read(pads, MS, tuning);
    expect(read()).toBeNull();
    expect(read(at(0, [0]))?.pressed.size).toBe(0);
    read(at(0));
    expect(read(at(0, [0]))?.pressed.size).toBe(1);
    read(at(0));
    read();
    expect(read(at(0, [0]))?.pressed.size).toBe(0);
    read(at(0));
    // Held through a change of screen, on either of two.
    read(at(0, [0]), at(1, [1]));
    controllers.forget();
    expect(read(at(0, [0]), at(1, [1]))?.pressed.size).toBe(0);
  });

  it('is never one of an unknown layout, whose axes may rest at one end', () => {
    const odd = at(0, [], { mapping: '', axes: [0, 0, -1, -1] });
    expect(picked([odd], [odd, at(1)], [at(0, [], { connected: false })])).toEqual([null, 1, null]);
  });
});

describe('walking through a menu', () => {
  const steps = (state: PadLike, ms: number): number => {
    const reader = new PadReader();
    let count = 0;
    for (let at = 0; at < ms; at += MS) count += Math.abs(reader.read(state, MS, tuning).step.y);
    return count;
  };

  it('steps at once, then waits, then keeps on', () => {
    const { repeatFirstMs, repeatNextMs } = tuning;
    expect(steps(pad([13]), repeatFirstMs - 50)).toBe(1);
    expect(steps(pad([13]), repeatFirstMs + repeatNextMs * 3)).toBeGreaterThanOrEqual(3);
    expect(steps(pad([], [0, 1, 0, 0]), repeatFirstMs - 50)).toBe(1);
  });

  it('waits for a stick held through a change of screen to come to rest', () => {
    const reader = new PadReader();
    const up = pad([], [0, -1, 0, 0]);
    const step = (state: PadLike) => reader.read(state, MS, tuning).step.y;
    expect(step(up)).toBe(-1);
    reader.forget();
    for (let i = 0; i < 60; i++) expect(step(up)).toBe(0);
    // It still walks the mech, should the game have the controls.
    expect(reader.read(up, MS, tuning).left.y).toBe(-1);
    expect(step(pad())).toBe(0);
    expect(step(up)).toBe(-1);
  });

  it('takes one way at a time from a diagonal', () => {
    const { step } = new PadReader().read(pad([], [0.7, 0.72, 0, 0]), MS, tuning);
    expect(step).toEqual({ x: 0, y: 1 });
  });
});

describe('aiming by stick', () => {
  const from = { x: 100, y: 100 };
  const enemy = (x: number, y: number) => ({ x, y, radius: 14 });
  const turned = (point: { x: number; y: number }): number =>
    (Math.atan2(point.y - from.y, point.x - from.x) * 180) / Math.PI;

  it('puts the point along the stick, farther the farther it is pushed', () => {
    expect(padAim(from, 0, 0, [], tuning)).toEqual({ x: 100 + tuning.aimNear, y: 100 });
    expect(padAim(from, 0, 1, [], tuning)).toEqual({ x: 100 + tuning.aimFar, y: 100 });
  });

  it('draws it part of the way to an enemy near the line, and out to it', () => {
    const near = enemy(400, 140);
    const angle = turned(near);
    const aim = padAim(from, 0, 1, [near], tuning);
    expect(turned(aim)).toBeGreaterThan(0);
    expect(turned(aim)).toBeLessThan(angle);
    expect(Math.hypot(aim.x - 100, aim.y - 100)).toBeCloseTo(Math.hypot(300, 40), 6);
  });

  it('leaves it alone with the pull off, and for an enemy far from the line', () => {
    const free = padAim(from, 0, 1, [], tuning);
    expect(padAim(from, 0, 1, [enemy(400, 140)], { ...tuning, pull: 0 })).toEqual(free);
    expect(padAim(from, 0, 1, [enemy(150, 400)], tuning)).toEqual(free);
  });

  it('never jumps as an enemy comes into the pull', () => {
    let last = 0;
    for (let y = 400; y >= 100; y -= 1) {
      const now = turned(padAim(from, 0, 1, [enemy(400, y)], tuning));
      expect(Math.abs(now - last)).toBeLessThan(1);
      last = now;
    }
  });
});
