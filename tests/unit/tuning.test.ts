import { describe, expect, it } from 'vitest';
import type { Spec } from '../../src/config/spec';
import { defaultTuning, tuning, tuningSpec } from '../../src/config/tuning';

const entries = Object.entries(tuningSpec).flatMap(([group, specs]) =>
  Object.entries(specs as Record<string, Spec>).map(([key, spec]) => ({
    name: `${group}.${key}`,
    spec,
  })),
);
const numbers = entries.flatMap(({ name, spec }) =>
  spec.kind === 'number' ? [{ name, spec }] : [],
);
const colors = entries.flatMap(({ name, spec }) => (spec.kind === 'color' ? [{ name, spec }] : []));

/** Not groups of their own: the spec itself, and some numbers of its group for offline parts. */
const NO_GROUPS = ['tuningSpec', 'offlinePartSpec'];

/** Every group each file in src/config sets out for the spec, by the file's own name for them. */
const groupsOf = Object.values(
  import.meta.glob<Record<string, unknown>>('../../src/config/*.ts', { eager: true }),
).flatMap((module) =>
  Object.entries(module).flatMap(([name, groups]) =>
    /(Spec|Sounds)$/.test(name) && !NO_GROUPS.includes(name)
      ? Object.entries(groups as object).map(([group, specs]) => ({ name, group, specs }))
      : [],
  ),
);

const choices = entries.flatMap(({ name, spec }) =>
  spec.kind === 'choice' ? [{ name, spec }] : [],
);

describe('tuning spec', () => {
  it('has no two groups of one name, where the later would quietly take the place of the first', () => {
    expect(groupsOf.length).toBeGreaterThan(60);
    const lost = groupsOf.filter(
      ({ group, specs }) => (tuningSpec as Record<string, unknown>)[group] !== specs,
    );
    expect(lost.map(({ name, group }) => `${name}.${group}`)).toEqual([]);
  });

  it.each(numbers)('$name starts inside its slider range', ({ spec }) => {
    expect(spec.step).toBeGreaterThan(0);
    expect(spec.min).toBeLessThan(spec.max);
    expect(spec.value).toBeGreaterThanOrEqual(spec.min);
    expect(spec.value).toBeLessThanOrEqual(spec.max);
  });

  it.each(numbers)('$name starts on a slider step', ({ spec }) => {
    // A range input silently rounds its value to min + k × step, so a value
    // off the steps would change the moment the panel showed it.
    const steps = (spec.value - spec.min) / spec.step;
    expect(Math.abs(steps - Math.round(steps))).toBeLessThan(1e-9);
  });

  it.each(colors)('$name is a #rrggbb colour', ({ spec }) => {
    expect(spec.value).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('tuning choices', () => {
  it.each(choices)('$name starts as one of its names, each there once', ({ spec }) => {
    expect(spec.options).toContain(spec.value);
    expect(new Set(spec.options).size).toBe(spec.options.length);
  });
});

describe('tuning values', () => {
  it('start at the values in the spec', () => {
    const fresh = defaultTuning() as unknown as Record<string, Record<string, unknown>>;
    for (const { name, spec } of entries) {
      const [group, key] = name.split('.') as [string, string];
      expect(fresh[group]![key], name).toBe(spec.value);
    }
  });

  it('come as a fresh copy each time', () => {
    const a = defaultTuning();
    a.loop.maxStepsPerFrame = 9;
    expect(defaultTuning().loop.maxStepsPerFrame).toBe(4);
    expect(tuning.loop.maxStepsPerFrame).toBe(4);
  });
});
