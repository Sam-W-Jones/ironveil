import { describe, expect, it } from 'vitest';
import { bind, canBind, DEFAULT_BINDINGS, isBound, keyName } from '../../src/input/bindings';
import { SettingsSchema } from '../../src/save/settings';

describe('the settings', () => {
  const usual = SettingsSchema.parse({});

  it('start with everything on and nothing helped', () => {
    expect(usual).toMatchObject({ volume: 1, shake: true, flashes: true, assist: 1, hints: [] });
    expect(usual.keys).toEqual(DEFAULT_BINDINGS);
  });

  it('come back from a save as they went in', () => {
    const changed = {
      ...usual,
      volume: 0.4,
      quality: 'low',
      assist: 0.85,
      hudSize: 1.25,
      text: 'large',
    };
    expect(SettingsSchema.parse(JSON.parse(JSON.stringify(changed)))).toEqual(changed);
  });

  it('start with the text normal, and a save from before it has that', () => {
    expect(usual.text).toBe('normal');
    expect(SettingsSchema.parse({ volume: 0.5 }).text).toBe('normal');
    expect(SettingsSchema.parse({ text: 'huge' }).text).toBe('normal');
  });

  it('lose only what is wrong in them', () => {
    const spoilt = {
      volume: 7,
      effects: 0.5,
      quality: 'ultra',
      assist: 0.1,
      hints: ['move'],
      keys: 3,
    };
    expect(SettingsSchema.parse(spoilt)).toEqual({ ...usual, effects: 0.5, hints: ['move'] });
  });
});

describe('what the cutscenes keep beside the settings', () => {
  it('is nothing at first, and a save from before them has none', () => {
    expect(SettingsSchema.parse({ volume: 0.5 })).toMatchObject({ landings: [], entrances: [] });
    const met = SettingsSchema.parse({ entrances: ['loom'], landings: ['skid'] });
    expect(met).toMatchObject({ entrances: ['loom'], landings: ['skid'] });
    expect(SettingsSchema.parse({ entrances: 'loom' }).entrances).toEqual([]);
  });
});

describe('the keys', () => {
  it('swap when one is given a key another has', () => {
    const swapped = bind(DEFAULT_BINDINGS, 'dash', 'KeyE');
    expect(swapped).toEqual({ ...DEFAULT_BINDINGS, dash: 'KeyE', interact: 'Space' });
  });

  it('never take the keys that menus and the refit bay need', () => {
    for (const code of [
      'Escape',
      'Enter',
      'Tab',
      'ArrowUp',
      'Digit3',
      'Numpad6',
      'F5',
      'Backquote',
    ]) {
      expect(canBind(code), code).toBe(false);
      expect(bind(DEFAULT_BINDINGS, 'dash', code)).toBe(DEFAULT_BINDINGS);
    }
    for (const code of ['KeyM', 'ShiftLeft', 'Digit8', 'Comma']) expect(canBind(code)).toBe(true);
  });

  it('always leave the arrows walking', () => {
    const moved = bind(DEFAULT_BINDINGS, 'up', 'KeyI');
    expect(isBound(moved, 'up', 'KeyI')).toBe(true);
    expect(isBound(moved, 'up', 'ArrowUp')).toBe(true);
    expect(isBound(moved, 'up', 'KeyW')).toBe(false);
  });

  it('go back to the usual ones when a save has two the same', () => {
    const keys = { ...DEFAULT_BINDINGS, dash: 'KeyE' };
    expect(SettingsSchema.parse({ keys }).keys).toEqual(DEFAULT_BINDINGS);
  });

  it('are called what they are called on the keyboard', () => {
    expect(
      ['KeyW', 'Digit8', 'Space', 'ShiftLeft', 'PageDown'].map((code) => keyName(code)),
    ).toEqual(['W', '8', 'Space', 'Left Shift', 'Page Down']);
    // A French keyboard has Z where W is on others.
    expect(keyName('KeyW', new Map([['KeyW', 'z']]))).toBe('Z');
  });
});
