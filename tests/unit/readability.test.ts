import { describe, expect, it } from 'vitest';
import { tuningSpec } from '../../src/config/tuning';
import { LAYER } from '../../src/game/layers';

/**
 * The readability rules (design: "Enemy bullets own their colours"; plan,
 * task 9) checked against the starting values in tuning.ts, so a new colour
 * cannot quietly break them. Colours picked in the debug panel are not
 * checked.
 */

/** Every colour in tuning.ts, by its group.key name. */
const colours = new Map<string, string>();
for (const [group, entries] of Object.entries(tuningSpec)) {
  for (const [key, spec] of Object.entries(entries)) {
    if (spec.kind === 'color') colours.set(`${group}.${key}`, spec.value);
  }
}

const RESERVED = ['bullets.enemyColor', 'bullets.playerColor', 'hitbox.color'];

/** The room's surfaces that bullets fly over. Bullets end where they meet cover, so its edge is left out. */
const SURFACES = [
  'view.background',
  'room.floorColor',
  'room.gridColor',
  'room.wallColor',
  'room.coverColor',
];

const colour = (name: string): string => {
  const value = colours.get(name);
  if (!value) throw new Error(`no colour ${name}`);
  return value;
};

/** '#rrggbb' as linear sRGB channels from 0 to 1. */
function linear(hex: string): number[] {
  return [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
}

/** Relative luminance, as WCAG defines it. */
function luminance(hex: string): number {
  const [r, g, b] = linear(hex) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, from 1 (none) to 21 (black on white). */
function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** The colour in CIE L*a*b* (D65), where distance roughly matches how different colours look. */
function lab(hex: string): number[] {
  const [r, g, b] = linear(hex) as [number, number, number];
  const xyz = [
    (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047,
    0.2126 * r + 0.7152 * g + 0.0722 * b,
    (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883,
  ];
  const [x, y, z] = xyz.map((t) =>
    t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116,
  ) as [number, number, number];
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** CIE76 colour difference. About 2 is just noticeable; 25 is plainly a different colour. */
function difference(a: string, b: string): number {
  const [p, q] = [lab(a), lab(b)];
  return Math.hypot(...p.map((value, i) => value - (q[i] ?? 0)));
}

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

  it('make the hitbox stand out from its ring', () => {
    expect(contrast(colour('hitbox.color'), colour('hitbox.outlineColor'))).toBeGreaterThan(7);
  });
});

/** The colours drawn in the room itself: not the HUD's, nor the refit screen's, which sit over it. */
const IN_ROOM = [...colours.keys()].filter(
  (name) => !name.startsWith('hud.') && !name.startsWith('refit.'),
);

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

describe('the draw order', () => {
  it('goes floor, salvage, floor marks, mechs, effects, your bullets, enemy bullets, hitbox', () => {
    const order = [
      LAYER.room,
      LAYER.salvage,
      LAYER.floorMarks,
      LAYER.mechs,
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
