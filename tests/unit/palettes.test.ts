import { describe, expect, it } from 'vitest';
import { PALETTE_IDS, PALETTES, type PaletteId } from '../../src/config/palettes';
import { defaultTuning } from '../../src/config/tuning';
import { colours, contrast, difference, litColours, type Eyes } from './colours';

/** The eyes each pair is meant for, besides those that see every colour. */
const MEANT_FOR: Readonly<Record<PaletteId, readonly Eyes[]>> = {
  standard: ['all'],
  redGreen: ['all', 'noRed', 'noGreen'],
  blueYellow: ['all', 'noBlue'],
};

/** Every colour that can be in the room with the bullets. */
const IN_ROOM = [
  ...[...colours].filter(([name]) => !/^(hud|runHud|refit|codex|bullets)\./.test(name)),
  ...litColours,
];

describe('the colours of bullets', () => {
  it('start as the tuning has them', () => {
    const { enemyColor, playerColor } = defaultTuning().bullets;
    expect(PALETTES.standard).toMatchObject({ enemy: enemyColor, player: playerColor });
  });

  for (const id of PALETTE_IDS) {
    const { enemy, player, label } = PALETTES[id];

    it(`${label}: tell an enemy's from yours, and both from all else, for the eyes they are for`, () => {
      for (const eyes of MEANT_FOR[id]) {
        expect(difference(enemy, player, eyes), `the pair, ${eyes}`).toBeGreaterThan(40);
        for (const [name, colour] of IN_ROOM) {
          const what = `${name}, ${eyes}`;
          expect(difference(enemy, colour, eyes), `enemy against ${what}`).toBeGreaterThan(19);
          expect(difference(player, colour, eyes), `yours against ${what}`).toBeGreaterThan(19);
        }
      }
    });

    it(`${label}: show round the dark middle of a phantom`, () => {
      const middle = colours.get('phantoms.holeColor')!;
      expect(contrast(enemy, middle)).toBeGreaterThan(5);
      for (const eyes of MEANT_FOR[id]) {
        expect(difference(enemy, middle, eyes), eyes).toBeGreaterThan(40);
      }
    });

    it(`${label}: stand out from the lit floor`, () => {
      const floor = colours.get('floor.litColor')!;
      expect(contrast(enemy, floor)).toBeGreaterThan(3);
      expect(contrast(player, floor)).toBeGreaterThan(3);
    });
  }
});
