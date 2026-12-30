import { color, num } from './spec';

/**
 * Light in the fight (plan, Phase 5): what you carry, what shots and guns
 * throw on the floor, and what the Veil does to the picture's edge. Each
 * sector's own light is in sectors.json.
 */
export const lightSpec = {
  light: {
    /** The lamp you carry. How much of it burns is each sector's `lamp`. */
    lampColor: color('#ffdcae'),
    /** What it does to the mechs and cover round you, next to stage.keyLight. */
    lampLight: num(3.2, 0, 10, 0.1, ''),
    /** What it does to the floor, as a multiple of the floor's own light. Much more than this, and bullets are lost in it. */
    lampFloor: num(1.1, 0, 6, 0.1, '×'),
    lampRadius: num(330, 50, 900, 10, 'px'),
    /** How far ahead of you it points. */
    lampAhead: num(110, 0, 400, 10, 'px'),
    /**
     * The light a bullet throws on the floor under it: how strongly it covers
     * the floor's own colour, how bright it is, and how far it goes. However
     * many overlap, the floor never gets brighter than one. Low quality has none.
     */
    shotAlpha: num(0.3, 0, 1, 0.05, ''),
    shotLight: num(0.1, 0, 0.5, 0.01, ''),
    shotRadius: num(40, 5, 120, 1, 'px'),
    /** The light of a gun's flash and of a burst on the floor, and how far a gun's goes. */
    flashFloor: num(2, 0, 12, 0.1, '×'),
    flashRadius: num(120, 10, 400, 5, 'px'),
    /** How much colour each point of exposure takes from the picture's edge, and how much light. Low quality takes none. */
    edgeDrain: num(0.14, 0, 0.5, 0.01, ''),
    edgeDark: num(0.05, 0, 0.3, 0.01, ''),
  },
};
