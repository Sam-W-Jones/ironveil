import { describe, expect, it } from 'vitest';
import { getPath, numericPaths, setPath } from '../../src/ui/paths';

const sample = {
  id: 'room',
  width: 1280,
  flags: { open: true, depth: 2 },
  cover: [
    { x: 1, y: 2 },
    { x: 3, y: 4 },
  ],
  none: null,
};

describe('numericPaths', () => {
  it('lists every number, in the order the value holds them', () => {
    expect(numericPaths(sample)).toEqual([
      ['width'],
      ['flags', 'depth'],
      ['cover', 0, 'x'],
      ['cover', 0, 'y'],
      ['cover', 1, 'x'],
      ['cover', 1, 'y'],
    ]);
  });

  it('finds nothing in text, booleans and null', () => {
    expect(numericPaths({ a: 'x', b: false, c: null })).toEqual([]);
  });
});

describe('getPath', () => {
  it('reads values inside objects and arrays', () => {
    expect(getPath(sample, ['cover', 1, 'y'])).toBe(4);
    expect(getPath(sample, ['flags'])).toBe(sample.flags);
    expect(getPath(sample, [])).toBe(sample);
  });

  it('gives undefined for a path that is not there', () => {
    expect(getPath(sample, ['cover', 5, 'x'])).toBeUndefined();
    expect(getPath(sample, ['width', 'x'])).toBeUndefined();
    expect(getPath(sample, ['none', 'x'])).toBeUndefined();
  });
});

describe('setPath', () => {
  it('changes a value in place', () => {
    const value = structuredClone(sample);
    setPath(value, ['cover', 1, 'x'], 30);
    setPath(value, ['flags', 'depth'], 7);
    expect(value.cover[1]!.x).toBe(30);
    expect(value.flags.depth).toBe(7);
    expect(sample.cover[1]!.x).toBe(3);
  });

  it('refuses an empty path or a missing parent', () => {
    const value = structuredClone(sample);
    expect(() => setPath(value, [], 1)).toThrow();
    expect(() => setPath(value, ['cover', 5, 'x'], 1)).toThrow('No value at cover.5.x');
  });
});
