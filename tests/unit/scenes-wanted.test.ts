import { describe, expect, it } from 'vitest';
import { scenesWanted } from '../../src/game/scenesWanted';

describe('whether cutscenes play', () => {
  const asks = (cutscenes: boolean, address: string) =>
    scenesWanted({ cutscenes }, new URLSearchParams(address));

  it('goes by the setting', () => {
    expect(asks(true, 'seed=7')).toBe(true);
    expect(asks(false, 'seed=7')).toBe(false);
  });

  it('is off with scenes=0 in the address, and that never turns them on', () => {
    expect(asks(true, 'seed=7&scenes=0')).toBe(false);
    expect(asks(false, 'scenes=1')).toBe(false);
  });
});
