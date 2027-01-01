import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { budgetOf, overweight, powerLeft, speedShare, type Budget } from '../../src/sim/budget';
import { DEFAULT_BUILD_ID, fittedParts, type Build } from '../../src/sim/build';

const content = loadBuiltInContent();
const start: Build = content.builds.get(DEFAULT_BUILD_ID)!.slots;
const budget = (build: Build): Budget => budgetOf(fittedParts(build, content.parts));
const rules = { slowPerUnit: 0.04, minSpeedShare: 0.5 };
/** A budget with this much weight against a carry of 12. */
const carrying = (weight: number): Budget => ({ ...budget(start), weight, carry: 12 });

describe('a build budget', () => {
  it('adds up the starting parts: 4 of 14 power, 7 of 12 weight, no heat load', () => {
    expect(budget(start)).toEqual({
      powerSupply: 14,
      powerDraw: 4,
      weight: 7,
      carry: 12,
      heatLoad: 0,
    });
    expect(powerLeft(budget(start))).toBe(10);
  });

  it('counts each part fitted, and nothing for an empty slot', () => {
    const both = budget({ ...start, rightArm: 'scattergun' });
    expect(both).toMatchObject({ powerDraw: 7, weight: 11, heatLoad: 8 });
    expect(budget({ ...start, leftArm: null })).toMatchObject({ powerDraw: 2, weight: 4 });
  });

  it("does not count the legs' weight: they carry the rest", () => {
    const legs = content.parts.get('biped-legs')!;
    expect('weight' in legs).toBe(false);
    expect(budgetOf([legs])).toEqual({
      powerSupply: 0,
      powerDraw: 2,
      weight: 0,
      carry: 12,
      heatLoad: 0,
    });
  });

  it('goes below zero power when the parts draw more than the core supplies', () => {
    expect(powerLeft({ ...budget(start), powerDraw: 17 })).toBe(-3);
  });
});

describe('weight', () => {
  it('leaves full speed within what the legs carry', () => {
    expect(overweight(carrying(12))).toBe(0);
    expect(speedShare(carrying(12), rules)).toBe(1);
    expect(speedShare(carrying(3), rules)).toBe(1);
  });

  it('takes a share off for each unit over', () => {
    expect(overweight(carrying(15))).toBe(3);
    expect(speedShare(carrying(15), rules)).toBeCloseTo(0.88, 12);
    expect(speedShare(carrying(12.5), rules)).toBeCloseTo(0.98, 12);
  });

  it('never slows the mech below the floor', () => {
    expect(speedShare(carrying(40), rules)).toBe(0.5);
    expect(speedShare(carrying(40), { slowPerUnit: 1, minSpeedShare: 0.2 })).toBe(0.2);
  });

  it('never slows the mech at all with no slowing per unit', () => {
    expect(speedShare(carrying(40), { ...rules, slowPerUnit: 0 })).toBe(1);
  });

  it('starts with the tuning that ships', () => {
    expect(defaultTuning().weight).toEqual(rules);
  });
});
