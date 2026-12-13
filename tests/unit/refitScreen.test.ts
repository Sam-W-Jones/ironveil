import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { lookOf } from '../../src/game/mechLook';
import {
  budgetBars,
  partHeading,
  partNumbers,
  refitModel,
  slotText,
  type Fitted,
} from '../../src/game/refitInfo';
import {
  attachPoint,
  barBox,
  boxAnchor,
  headingPoint,
  iconPoint,
  onScreen,
  openShare,
  schematicCentre,
  slideShare,
  slotAt,
  slotBox,
  type Box,
} from '../../src/game/refitLayout';
import { mechStats, noneOffline, SLOT_NAMES, type Build } from '../../src/sim/build';
import type { Refit } from '../../src/sim/refit';
import { dropPart } from '../../src/sim/salvage';
import { NO_INPUT } from '../../src/sim/player';
import { step } from '../../src/sim/world';
import { makeWorld } from './worlds';

const content = loadBuiltInContent();
const look = tuning.refit;
const { view } = tuning;

const START: Build = {
  core: 'fission-core',
  legs: 'biped-legs',
  leftArm: 'autocannon',
  rightArm: null,
  head: null,
  back: null,
};

const overlap = (a: Box, b: Box): boolean =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

const inView = (box: Box): boolean =>
  box.x >= 0 && box.y >= 0 && box.x + box.width <= view.width && box.y + box.height <= view.height;

describe('the refit screen layout', () => {
  const boxes = SLOT_NAMES.map((slot) => slotBox(slot, look, view));
  const bars = [0, 1, 2].map((i) => barBox(i, look, view));

  it('fits every box and bar in the view, none on another', () => {
    const all = [...boxes, ...bars];
    for (const box of all) expect(inView(box)).toBe(true);
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => expect(overlap(a, b)).toBe(false)));
  });

  it('keeps the boxes clear of the schematic, even with the widest parts fitted', () => {
    const wide = lookOf(
      { ...START, core: 'overclocked-core', legs: 'hover-legs', rightArm: 'charge-lance' },
      content,
      noneOffline(),
    );
    const centre = schematicCentre(look, view);
    for (const slot of SLOT_NAMES) {
      const end = onScreen(
        attachPoint(slot, wide, tuning.arms.spread),
        centre,
        look.schematicScale,
      );
      expect(slotAt(end, SLOT_NAMES, look, view)).toBeNull();
      expect(end.x).toBeGreaterThan(centre.x - look.columnGap);
      expect(end.x).toBeLessThan(centre.x + look.columnGap);
    }
  });

  it("starts each slot's line on the side of its box that faces the mech", () => {
    const centre = schematicCentre(look, view);
    for (const slot of SLOT_NAMES) {
      const box = slotBox(slot, look, view);
      const start = boxAnchor(slot, look, view);
      const facing = box.x < centre.x ? box.x + box.width : box.x;
      expect(start.x).toBe(facing);
    }
  });

  it('draws the schematic facing up: the head at the top, the left arm on the left', () => {
    const shown = lookOf(
      { ...START, rightArm: 'scattergun', head: 'scanner' },
      content,
      noneOffline(),
    );
    const centre = schematicCentre(look, view);
    const at = (slot: (typeof SLOT_NAMES)[number]) =>
      onScreen(attachPoint(slot, shown, tuning.arms.spread), centre, look.schematicScale);
    expect(at('head').y).toBeLessThan(centre.y);
    expect(at('head').x).toBe(centre.x);
    expect(at('leftArm').x).toBeLessThan(centre.x);
    expect(at('rightArm').x).toBeGreaterThan(centre.x);
    expect(at('legs').x).toBeLessThan(centre.x);
    expect(at('back').y).toBeGreaterThan(centre.y);
  });

  it('finds the slot whose box is clicked, and none between boxes', () => {
    for (const slot of SLOT_NAMES) {
      const box = slotBox(slot, look, view);
      const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      expect(slotAt(middle, SLOT_NAMES, look, view)).toBe(slot);
    }
    expect(slotAt(schematicCentre(look, view), SLOT_NAMES, look, view)).toBeNull();
    expect(slotAt({ x: 0, y: 0 }, SLOT_NAMES, look, view)).toBeNull();
  });

  it('puts the heading above the boxes and the part on the floor at its right end', () => {
    const top = headingPoint(look, view);
    const icon = iconPoint(look, view);
    expect(top.y).toBeLessThan(Math.min(...boxes.map((box) => box.y)));
    expect(icon.x).toBeGreaterThan(top.x);
    expect(icon.x).toBeLessThan(view.width);
  });
});

describe('the refit screen motion', () => {
  const open = (age: number, ending: Refit['ending'] = null): Refit => ({
    salvageId: 0,
    partId: 'scanner',
    age,
    selected: 'head',
    ending,
  });

  it('opens over the zoom time, 300 ms, and stays open', () => {
    expect(openShare(open(0), look, 0)).toBe(0);
    expect(openShare(open(10), look, 0)).toBeCloseTo(9 / 18);
    expect(openShare(open(19), look, 0)).toBe(1);
    expect(openShare(open(500), look, 0.5)).toBe(1);
  });

  it('slides a fitted part on over 450 ms, then closes over the zoom time', () => {
    const fitted = (age: number) =>
      open(100, { slot: 'head', replaced: null, replacedOffline: false, age });
    expect(slideShare(open(100), look, 0)).toBe(0);
    expect(slideShare(fitted(0), look, 0)).toBe(0);
    expect(slideShare(fitted(28), look, 0)).toBe(1);
    expect(openShare(fitted(28), look, 0)).toBe(1);
    expect(openShare(fitted(37), look, 0)).toBeCloseTo(9 / 18);
    expect(openShare(fitted(46), look, 0)).toBe(0);
  });

  it('closes from however far open it was, without a jump, when left at once', () => {
    const left = (age: number, endingAge: number) =>
      open(age, { slot: null, replaced: null, replacedOffline: false, age: endingAge });
    expect(slideShare(left(10, 2), look, 0)).toBe(0);
    // Left a third of the way open: it carries on from there.
    expect(openShare(left(7, 0), look, 0)).toBeCloseTo(openShare(open(7), look, 0));
    expect(openShare(left(40, 19), look, 0)).toBe(0);
  });
});

describe('the refit screen words and bars', () => {
  it('heads the part with its name, kind and tier, and says when it is offline', () => {
    const lance = content.parts.get('charge-lance')!;
    expect(partHeading(lance, false)).toBe('Charge lance  ·  arm  ·  prototype');
    expect(partHeading(lance, true)).toBe('Charge lance  ·  arm  ·  prototype  ·  offline');
  });

  it('gives each kind of part its numbers', () => {
    const numbers = (id: string) => partNumbers(content.parts.get(id)!);
    expect(numbers('fission-core')).toBe(
      'power +10   weight 4   heat load 0   pips 3   heat 100   cools 30/s',
    );
    expect(numbers('hover-legs')).toBe('power 3   carries 10   heat load 4   speed 250   dash 230');
    expect(numbers('autocannon')).toBe(
      'power 2   weight 3   heat load 0   8 shots/s   heat 4 a shot',
    );
    expect(numbers('scanner')).toBe('power 2   weight 1   heat load 2   warns 450 ms ahead');
    expect(numbers('pulse')).toBe('power 2   weight 2   heat load 2   reach 130   recharge 8 s');
  });

  it('shows what each slot holds, whether it is offline, and whether the part fits', () => {
    const fitted: Fitted = { build: START, offline: { ...noneOffline(), leftArm: true } };
    expect(slotText('leftArm', fitted, null, content)).toBe(
      '3  left arm\nAutocannon, offline\nfits',
    );
    expect(slotText('head', fitted, 'kind', content)).toBe('5  head\nempty\nwrong slot');
    expect(slotText('core', fitted, 'power', content)).toBe(
      '1  core\nFission core\nneeds more power',
    );
  });

  const stats = (build: Build) => mechStats(build, content, tuning, noneOffline());

  it('shows power, weight and heat load against their limits', () => {
    const bars = budgetBars(stats(START), null);
    expect(bars.map((bar) => [bar.label, bar.now, bar.then, bar.limit, bar.over])).toEqual([
      ['power', 4, 4, 10, false],
      ['weight', 7, 7, 12, false],
      ['heat', 0, 0, 100, false],
    ]);
    expect(bars.map((bar) => bar.text)).toEqual(['4 / 10', '7 / 12', '0 / 100']);
  });

  it('shows the change a fit would make, and a fit past a limit', () => {
    const lance = budgetBars(stats(START), stats({ ...START, rightArm: 'charge-lance' }));
    expect(lance.map((bar) => bar.text)).toEqual([
      '4 / 10  →  8 / 10',
      '7 / 12  →  13 / 12  speed 96%',
      '0 / 100  →  6 / 100',
    ]);
    expect(lance.map((bar) => bar.over)).toEqual([false, true, false]);
    const heavy: Build = {
      core: 'overclocked-core',
      legs: 'biped-legs',
      leftArm: 'charge-lance',
      rightArm: 'scattergun',
      head: 'scanner',
      back: 'pulse',
    };
    const [power] = budgetBars(stats(heavy), stats({ ...heavy, core: 'fission-core' }));
    expect(power).toMatchObject({ now: 13, then: 13, limit: 10, over: true, max: 16 });
  });
});

describe('the refit screen picture', () => {
  it('shows the fit picked, and once fitted, the mech before and after', () => {
    const world = makeWorld(1, 0);
    dropPart(world.floor, 'scattergun', world.player, false, world.tuning.salvage);
    step(world, { ...NO_INPUT, interact: true });
    const choosing = refitModel(world, content)!;
    expect(choosing).toMatchObject({ selected: 'leftArm', fitting: false });
    expect(choosing.after?.build.leftArm).toBe('scattergun');
    expect(choosing.before.build.leftArm).toBe('autocannon');
    // A slot of the wrong kind has nothing to show after.
    step(world, { ...NO_INPUT, pickSlot: 'head' });
    expect(refitModel(world, content)?.after).toBeNull();
    step(world, { ...NO_INPUT, pickSlot: 'rightArm' });
    step(world, { ...NO_INPUT, confirm: true });
    const fitting = refitModel(world, content)!;
    expect(fitting).toMatchObject({ selected: 'rightArm', fitting: true });
    expect(fitting.before.build.rightArm).toBeNull();
    expect(fitting.after?.build.rightArm).toBe('scattergun');
  });
});
