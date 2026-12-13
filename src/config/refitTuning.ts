import { color, num } from './spec';

/**
 * The refit screen's tuning (plan, Phase 2): the zoom, the schematic and its
 * slot boxes, the budget bars, the text and the colours. tuning.ts takes
 * these in, so they show in the debug panel with the rest. Places are in
 * the view's pixels, 960 by 540.
 */
export const refitSpec = {
  refit: {
    /** How dark the room goes behind the screen, once it is fully open. */
    dimAlpha: num(0.75, 0, 1, 0.05, ''),
    /** How far the camera zooms in on the mech while the screen is open. */
    zoom: num(2, 1, 4, 0.1, '×'),
    /** How long the zoom takes, in and out. The screen fades in and out with it. */
    zoomMs: num(300, 0, 1500, 50, 'ms'),
    /** How long a fitted part takes to slide onto the mech, before the zoom out. */
    slideMs: num(450, 0, 2000, 50, 'ms'),
    /** How far the part it replaced falls away while it fades. */
    dropDistance: num(60, 0, 200, 5, 'px'),

    /** The schematic: the mech drawn this many times its size, facing up. */
    schematicScale: num(4, 1, 8, 0.25, '×'),
    /** How far down the view the schematic's centre sits. */
    schematicY: num(250, 100, 440, 5, 'px'),
    /** The part on the floor, drawn at the top right this many times its size. */
    iconScale: num(1.5, 0.25, 3, 0.25, '×'),
    /** How far down the view the part's name sits. */
    headingY: num(20, 0, 100, 1, 'px'),
    /** How far the slot boxes stand to each side of the schematic's centre. */
    columnGap: num(150, 60, 400, 5, 'px'),
    /** The distance between the centres of two slot boxes, one above the other. */
    rowGap: num(100, 50, 200, 5, 'px'),
    boxWidth: num(190, 100, 300, 5, 'px'),
    boxHeight: num(58, 30, 100, 2, 'px'),
    /** The boxes' edges and the lines from them to the mech. */
    lineWidth: num(1, 0.5, 4, 0.5, 'px'),

    /** How far down the view the first budget bar sits. The others follow below it. */
    barsY: num(410, 300, 520, 5, 'px'),
    barWidth: num(260, 100, 500, 10, 'px'),
    barHeight: num(8, 2, 20, 1, 'px'),
    /** The distance from one bar to the next. */
    barGap: num(22, 10, 50, 1, 'px'),

    fontSize: num(13, 8, 24, 1, 'px'),
    /** The part's name, at the top. */
    headingSize: num(16, 8, 32, 1, 'px'),

    /** Most text, the bars and the line to the slot picked. Not white, which is the hitbox's alone. */
    textColor: color('#9fb4cc'),
    /** A slot the part cannot go in, and the keys. */
    mutedColor: color('#6b7686'),
    /** The boxes' edges and the lines to the mech. */
    lineColor: color('#3f4b5c'),
    /** The empty part of each bar. */
    trackColor: color('#1c222c'),
    /** What a fit would add to a bar. */
    gainColor: color('#e0a040'),
    /** What a fit would take off a bar. */
    lossColor: color('#4a5868'),
    /** A bar past its limit: power the core cannot supply, or weight that slows the mech. */
    overColor: color('#d8643c'),
  },
};
