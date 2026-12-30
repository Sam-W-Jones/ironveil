/**
 * The pairs of colours bullets come in (plan, Phase 6). The first is the
 * game's own, whose values are the tuning's. Each is held to the same rules
 * by tests/unit/palettes.test.ts: plain against the floor, unlike each other,
 * and unlike everything else in the room, also as seen by the eyes it is for.
 */
export const PALETTES = {
  standard: { label: 'Pink and cyan', enemy: '#ff2d8a', player: '#2de2ff' },
  /** For eyes that mix red and green up: far apart in yellow against blue, and in brightness. */
  redGreen: { label: 'Yellow and violet', enemy: '#ffff29', player: '#8b5ff2' },
  /** For eyes that mix blue and yellow up: greens and blues would fall in with the shields and salvage. */
  blueYellow: { label: 'Red and magenta', enemy: '#ff0019', player: '#d429ff' },
} as const;
export type PaletteId = keyof typeof PALETTES;
export const PALETTE_IDS = Object.keys(PALETTES) as PaletteId[];
