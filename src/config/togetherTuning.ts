import { num } from './spec';

/**
 * The tuning of the heads, back parts and couplings of Phase 12 that no one of
 * them owns: what each does is in src/data/parts.json, src/data/upgrades and
 * src/data/couplings.json. tuning.ts takes this in.
 */
export const togetherSpec = {
  together: {
    /** Of what a stand or a choice of prizes may be, a part that goes with your build is this many times as likely. */
    lean: num(2, 1, 10, 0.25, '×'),
    /** The mech takes up scrap this close to its centre. */
    heapReach: num(30, 0, 200, 5, 'px'),
    /** Missiles from a rack leave this far to each side of its middle... */
    rackSpread: num(11, 0, 40, 1, 'px'),
    /** ...and turned out by this much, so that they come over your shoulders. */
    rackFan: num(40, 0, 90, 5, '°'),
    /** A missile that hunts bullets looks for one this near. */
    huntReach: num(240, 0, 1000, 10, 'px'),
    /** How many of the enemies in reach a split beam goes to at most. */
    mostBeams: num(6, 1, 16, 1, ''),
    /** A bank is heard this long before it fires, since it does so by itself. */
    bankWarnMs: num(260, 0, 1000, 10, 'ms'),
    /** A head that picks whoever is about to fire counts this long as about to. */
    soonMs: num(900, 0, 3000, 50, 'ms'),
    /** A thrown shield flies back at this many times the speed it went. */
    discBack: num(1.25, 0.5, 3, 0.05, '×'),
    /** How high jets that lift you hold the mech, as it is drawn. */
    liftPx: num(64, 0, 200, 2, 'px'),
    /** ...and how fast they carry it off cover when their time is up over some. */
    carryOff: num(600, 400, 2000, 20, 'px/s'),
    /** A gun that greets what the hook brought beside you keeps at it for this long at most. */
    greetMs: num(250, 0, 2000, 10, 'ms'),
    /** An echo comes from at most this many of the places you dashed from. */
    mostEchoes: num(3, 1, 6, 1, ''),
  },
};
