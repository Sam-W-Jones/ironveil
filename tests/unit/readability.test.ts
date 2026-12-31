import { describe, expect, it } from 'vitest';
import { LAYER } from '../../src/game/layers';
import { tuningSpec } from '../../src/config/tuning';
import { colours, contrast, difference, litColours, mixed } from './colours';

/**
 * The readability rules (design: "Enemy bullets own their colours"; plan,
 * task 9) checked against the starting values in tuning.ts, so a new colour
 * cannot quietly break them. Colours picked in the debug panel are not
 * checked.
 */

const RESERVED = ['bullets.enemyColor', 'bullets.playerColor', 'hitbox.color'];

/**
 * The floor that bullets fly over. The tops of walls and cover are lit
 * models with no colour of their own here: picture.spec.ts looks at those.
 */
const SURFACES = ['view.background', 'floor.baseColor', 'floor.litColor', 'floor.seamColor'];

const colour = (name: string): string => {
  const value = colours.get(name);
  if (!value) throw new Error(`no colour ${name}`);
  return value;
};

describe('the reserved colours', () => {
  it('are each plainly unlike every other colour in the game', () => {
    for (const reserved of RESERVED) {
      for (const [name, value] of colours) {
        if (RESERVED.includes(name)) continue;
        const gap = difference(colour(reserved), value);
        expect(gap, `${name} against ${reserved}`).toBeGreaterThanOrEqual(25);
      }
    }
  });

  it('are plainly unlike each other', () => {
    for (const a of RESERVED) {
      for (const b of RESERVED) {
        if (a < b)
          expect(difference(colour(a), colour(b)), `${a} against ${b}`).toBeGreaterThan(40);
      }
    }
  });

  it('make bullets stand out from everything in the room they fly over', () => {
    for (const bullet of ['bullets.enemyColor', 'bullets.playerColor']) {
      for (const surface of SURFACES) {
        const ratio = contrast(colour(bullet), colour(surface));
        expect(ratio, `${bullet} over ${surface}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('are nowhere in the middle of a phantom, which is dark where a bullet is bright', () => {
    const [ring, middle] = [colour('bullets.enemyColor'), colour('phantoms.holeColor')];
    expect(contrast(ring, middle)).toBeGreaterThan(5);
    expect(difference(ring, middle)).toBeGreaterThan(80);
    // At its faintest, over the lightest floor, its ring still shows round that middle.
    const { faintest } = tuningSpec.phantoms;
    const over = (top: string, under: string): string => mixed(under, top, faintest.value);
    const floor = colour('floor.litColor');
    expect(contrast(over(ring, floor), over(middle, floor))).toBeGreaterThan(1.8);
  });

  it('make the hitbox stand out from its ring', () => {
    expect(contrast(colour('hitbox.color'), colour('hitbox.outlineColor'))).toBeGreaterThan(7);
  });
});

/** The colours drawn in the room itself: not the HUD's, nor the refit screen's, which sit over it. */
const IN_ROOM = [...colours.keys()].filter((name) => !/^(hud|runHud|refit)\./.test(name));

/** Phase 2's marks in the room (plan, task 10): parts on the floor, the scanner's warnings and the pulse's ring. */
const MARKS = ['salvage.color', 'scanner.color', 'pulse.color'];

describe("Phase 2's marks in the room", () => {
  it('are each plainly unlike the reserved colours, so none is read as a bullet or the hitbox', () => {
    for (const mark of MARKS) {
      for (const reserved of RESERVED) {
        const gap = difference(colour(mark), colour(reserved));
        expect(gap, `${mark} against ${reserved}`).toBeGreaterThanOrEqual(25);
      }
    }
  });

  it('are each plainly unlike every other colour in the room, so a part is never read as a warning', () => {
    for (const mark of MARKS) {
      for (const name of IN_ROOM) {
        if (name === mark) continue;
        const gap = difference(colour(mark), colour(name));
        expect(gap, `${mark} against ${name}`).toBeGreaterThanOrEqual(25);
      }
    }
  });

  it('stand out from the floor they lie on', () => {
    for (const mark of MARKS) {
      for (const surface of SURFACES) {
        expect(contrast(colour(mark), colour(surface)), `${mark} on ${surface}`).toBeGreaterThan(3);
      }
    }
  });
});

describe('what thrusters do to the floor and the air', () => {
  const OF_FLIGHT = ['jets.castColor', 'jets.threadColor', 'downwash.color'];

  it('is plainly unlike a warning or a phantom', () => {
    const others = [...colours.keys()].filter((name) => /^(telegraph|phantoms)\./.test(name));
    expect(others.length).toBeGreaterThan(2);
    for (const name of OF_FLIGHT) {
      for (const other of others) {
        const gap = difference(colour(name), colour(other));
        expect(gap, `${name} against ${other}`).toBeGreaterThanOrEqual(25);
      }
    }
  });
});

describe('a light that an enemy wears in place of the orange', () => {
  const means = ['telegraph.color', 'telegraph.shieldColor', ...MARKS];

  it('is there to check', () => {
    expect(litColours.length).toBeGreaterThan(0);
  });

  it('is plainly unlike the reserved colours, a warning, a shield, and what lies on the floor', () => {
    for (const [whose, light] of litColours) {
      for (const name of [...RESERVED, ...means]) {
        const gap = difference(light, colour(name));
        expect(gap, `${whose} against ${name}`).toBeGreaterThanOrEqual(25);
      }
    }
  });

  it('is nowhere near white', () => {
    for (const [whose, light] of litColours) {
      expect(contrast('#ffffff', light), whose).toBeGreaterThan(4);
    }
  });
});

describe('the draw order', () => {
  it('goes floor marks, effects, your bullets, enemy bullets, hitbox', () => {
    const order = [
      LAYER.floorMarks,
      LAYER.effects,
      LAYER.playerBullets,
      LAYER.enemyBullets,
      LAYER.hitbox,
    ];
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(new Set(order).size).toBe(order.length);
    expect(Object.keys(LAYER)).toHaveLength(order.length);
  });
});
