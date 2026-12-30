import { tuningSpec } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';

/** Shared by the tests of colours: how light they are, and how far apart they look. */

/** Every colour in tuning.ts, by its group.key name. */
export const colours = new Map<string, string>();
for (const [group, entries] of Object.entries(tuningSpec)) {
  for (const [key, spec] of Object.entries(entries)) {
    if (spec.kind === 'color') colours.set(`${group}.${key}`, spec.value);
  }
}

/** The lights that enemies wear in place of the orange, by whose and in which phase: they are in enemies.json. */
export const litColours: [name: string, colour: string][] = [
  ...loadBuiltInContent().enemies.values(),
].flatMap(({ id, model }) =>
  model.lit.map(({ color }, phase): [string, string] => [`${id}, phase ${phase + 1}`, color]),
);

/**
 * What eyes that lack one kind of cone see, as a matrix over linear RGB:
 * Machado, Oliveira and Fernandes (2009), at full severity.
 */
const EYES = {
  all: null,
  noRed: [
    0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998,
  ],
  noGreen: [
    0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881,
  ],
  noBlue: [
    1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039,
  ],
} as const;
export type Eyes = keyof typeof EYES;

function seen(rgb: number[], eyes: Eyes): number[] {
  const m = EYES[eyes];
  if (!m) return rgb;
  const [r, g, b] = rgb as [number, number, number];
  return [0, 3, 6].map((i) => Math.min(1, Math.max(0, m[i]! * r + m[i + 1]! * g + m[i + 2]! * b)));
}

/** '#rrggbb' as linear sRGB channels from 0 to 1. */
function linear(hex: string): number[] {
  return [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
}

/** `share` of the way from one colour to another, as the canvas blends them. */
export const mixed = (from: string, to: string, share: number): string =>
  '#' +
  [1, 3, 5]
    .map((i) => {
      const [a, b] = [from, to].map((hex) => parseInt(hex.slice(i, i + 2), 16)) as [number, number];
      return Math.round(a + (b - a) * share)
        .toString(16)
        .padStart(2, '0');
    })
    .join('');

/** Relative luminance, as WCAG defines it. */
export function luminance(hex: string): number {
  const [r, g, b] = linear(hex) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, from 1 (none) to 21 (black on white). */
export function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((p, q) => q - p) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** The colour in CIE L*a*b* (D65), where distance roughly matches how different colours look. */
function lab(hex: string, eyes: Eyes): number[] {
  const [r, g, b] = seen(linear(hex), eyes) as [number, number, number];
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

/** CIE76 colour difference, as `eyes` see it. About 2 is just noticeable; 25 is plainly a different colour. */
export function difference(a: string, b: string, eyes: Eyes = 'all'): number {
  const [p, q] = [lab(a, eyes), lab(b, eyes)];
  return Math.hypot(...p.map((value, i) => value - (q[i] ?? 0)));
}
