import { describe, expect, it } from 'vitest';
import { overlayScale } from '../../src/game/overlay';

describe('overlayScale', () => {
  it('gives each view pixel at least as many canvas pixels as the screen has', () => {
    expect(overlayScale(540, 540, 3)).toBe(1);
    expect(overlayScale(541, 540, 3)).toBe(2);
    expect(overlayScale(1080, 540, 3)).toBe(2);
    expect(overlayScale(1440, 540, 3)).toBe(3);
  });

  it('stays between 1 and the most allowed, even for a view squeezed to nothing', () => {
    expect(overlayScale(4320, 540, 3)).toBe(3);
    expect(overlayScale(2160, 540, 1)).toBe(1);
    expect(overlayScale(0, 540, 3)).toBe(1);
    expect(overlayScale(NaN, 540, 3)).toBe(1);
  });
});
