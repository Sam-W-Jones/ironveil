import { color, num } from './spec';

/**
 * What a fight leaves on the floor (plan, Phase 9, task 4): scorches, the
 * pieces of what died, and the pocks of shots on cover. All of it multiplies
 * the floor's own light, so it is dark where the floor is dark, and none of
 * it is ever as bright as salvage, a bullet or a warning.
 */
export const scarSpec = {
  scars: {
    /** On a dim floor the marks are stronger, for they multiply a floor that is nearly black: by how much more at the darkest, and the floor light below which it begins. */
    dimGain: num(1.6, 0, 4, 0.1, '×'),
    dimBelow: num(0.6, 0.1, 1.5, 0.05, ''),
    /** The most marks that stay on the floor at once. The oldest fade out as new ones come. */
    most: num(300, 20, 600, 10, ''),
    /** The share of them kept for pocks and grit, so that a gun held on a wall cannot push the scorches out. */
    chipShare: num(0.4, 0.05, 0.9, 0.05, ''),
    /** How long the oldest take to fade, and a new one to settle in. */
    fadeMs: num(1000, 100, 5000, 50, 'ms'),
    settleMs: num(300, 0, 2000, 50, 'ms'),
    /** Scorches: how far one reaches, as a multiple of the shell's circle or the machine's radius, and how dark it is at its heart (1 is black). */
    shellReach: num(0.3, 0.1, 1, 0.05, '×'),
    shellDark: num(0.35, 0, 0.9, 0.05, ''),
    deathReach: num(1.9, 0.5, 5, 0.1, '×'),
    deathDark: num(0.3, 0, 0.9, 0.05, ''),
    /** A boss's scorch, of its own size: it is the largest there is. */
    bossReach: num(1.45, 0.5, 4, 0.05, '×'),
    bossDark: num(0.4, 0, 0.9, 0.05, ''),
    /** Where a charge ends against cover. */
    chargeReach: num(1.5, 0.5, 4, 0.1, '×'),
    chargeDark: num(0.3, 0, 0.9, 0.05, ''),
    /** Where a blow of yours comes down on the floor, as a multiple of its ring, and the chips it or a ram throws up. */
    blowReach: num(0.5, 0.1, 2, 0.05, '×'),
    blowDark: num(0.4, 0, 0.9, 0.05, ''),
    blowChips: num(16, 0, 60, 1, ''),
    /** How much paler than the floor the faint ring round a scorch is. */
    ring: num(0.04, 0, 0.3, 0.01, ''),
    /** The pieces of a machine that died: how many plates and shards, and how many for a boss. */
    plates: num(2, 0, 8, 1, ''),
    shards: num(3, 0, 12, 1, ''),
    bossPieces: num(3, 1, 8, 1, '×'),
    /** How large a plate is, from edge to edge, and how many times as light as the floor it lies on (1 is the same). */
    plateSize: num(9, 3, 30, 1, 'px'),
    plateLift: num(1.15, 1, 3, 0.05, '×'),
    /** How much of the machine's paint a piece keeps: 0 is grey. */
    plateDull: num(0.2, 0, 1, 0.05, ''),
    /** A pock where a shot struck cover or a wall: how wide, how dark, how often one stays, and how often it is grit rather than a pock. */
    pockPx: num(3.2, 1, 8, 0.1, 'px'),
    pockDark: num(0.5, 0, 0.9, 0.05, ''),
    pockChance: num(0.6, 0, 1, 0.05, ''),
    gritShare: num(0.4, 0, 1, 0.05, ''),
    /** The chips that fly back from a strike: how many, how fast, how long, how wide, and their colour and strength. */
    chips: num(3, 0, 12, 1, ''),
    chipSpeed: num(170, 20, 600, 10, 'px/s'),
    chipLifeMs: num(360, 50, 1500, 10, 'ms'),
    chipPx: num(1.7, 0.5, 5, 0.1, 'px'),
    chipColor: color('#757069'),
    chipStrength: num(0.3, 0.05, 1.5, 0.05, ''),
  },
};
