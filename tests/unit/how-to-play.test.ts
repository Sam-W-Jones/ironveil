import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { SIGN_PIECES, SIGN_WORDS } from '../../src/game/signs';
import { DEFAULT_BINDINGS, bind } from '../../src/input/bindings';
import { controlRows, howToPlay } from '../../src/menu/howToPlayModel';
import { enemyName } from '../../src/menu/wording';

const everything = (keys = DEFAULT_BINDINGS) =>
  howToPlay(defaultTuning(), keys, 3)
    .columns.flat()
    .flatMap(({ lines }) => lines)
    .join(' ');

describe('the How to play page', () => {
  it('says the aim of a run, with the number of sectors', () => {
    const words = everything();
    expect(words).toMatch(/doors open when you win/);
    expect(words).toMatch(/far end/);
    expect(words).toMatch(/three sectors/);
  });

  it('quotes what offline does from tuning.ts, so that it cannot drift', () => {
    const tuning = defaultTuning();
    tuning.offline.legsSpeedShare = 0.35;
    tuning.offline.coreHeatShare = 0.25;
    tuning.offline.armFireRate = 4;
    const words = howToPlay(tuning, DEFAULT_BINDINGS, 3)
      .columns.flat()
      .flatMap(({ lines }) => lines)
      .join(' ');
    expect(words).toContain('35% speed');
    expect(words).toContain('twice as long between dashes');
    expect(words).toContain('25% of its heat');
    expect(words).toContain('at most 4 a second');
    // The core goes last, and nothing is said that armour.ts does not do.
    expect(words).toContain('The core goes last');
  });

  it('quotes how the heat drains from tuning.ts, so that it cannot drift', () => {
    const tuning = defaultTuning();
    tuning.heat.restMs = 600;
    tuning.heat.restCool = 8;
    tuning.heat.lockoutMs = 2000;
    const words = howToPlay(tuning, DEFAULT_BINDINGS, 3)
      .columns.flat()
      .flatMap(({ lines }) => lines)
      .join(' ');
    expect(words).toContain('lock for 2 s');
    expect(words).toContain('Stop firing for 0.6 s and it drains 8 times as fast');
    // 0.52, not 0.5: a gun that fires every 0.5 s never rests (the scattergun's pace).
    expect(everything()).toContain('Stop firing for 0.52 s and it drains 12 times');
  });

  it('says how to strip and upgrade a part, by the keys and the cost', () => {
    const tuning = defaultTuning();
    tuning.scrap.upgradeCost = 7;
    const words = howToPlay(tuning, DEFAULT_BINDINGS, 3)
      .columns.flat()
      .flatMap(({ lines }) => lines)
      .join(' ');
    expect(words).toContain('Press Z twice there to strip a part');
    expect(words).toContain(
      'For 7 scrap a part takes one of its two upgrades: press R or T twice.',
    );
  });

  it('says what a repair prize and a near miss do, by their numbers in the tuning', () => {
    const tuning = defaultTuning();
    tuning.prizes.repairPips = 3;
    tuning.graze.heat = 6;
    tuning.graze.rechargeMs = 250;
    const words = howToPlay(tuning, DEFAULT_BINDINGS, 3)
      .columns.flat()
      .flatMap(({ lines }) => lines)
      .join(' ');
    expect(words).toContain('one offline part and mends three pips more');
    expect(words).toContain('sheds 6 heat and takes 0.25 s off');
    expect(everything()).toContain('takes 0.15 s off');
  });

  it("explains every sign there is, in the doors' own words, but the one for where you have been", () => {
    const rows = howToPlay(defaultTuning(), DEFAULT_BINDINGS, 3)
      .columns.flat()
      .flatMap(({ signs }) => signs ?? []);
    const wanted = Object.keys(SIGN_PIECES).filter((sign) => sign !== 'been');
    expect(rows.map(({ sign }) => sign).sort()).toEqual(wanted.sort());
    for (const { sign, text } of rows) {
      const { word, line } = SIGN_WORDS[sign];
      expect(text.toLowerCase()).toBe(`${word}: ${line}`.toLowerCase());
    }
  });

  it('names the keys the player chose, and the mouse', () => {
    const keys = bind(DEFAULT_BINDINGS, 'dash', 'ShiftLeft');
    const rows = Object.fromEntries(controlRows(keys).map((row) => [row.action, row]));
    expect(rows.Dash).toEqual({
      action: 'Dash',
      keys: 'Left Shift, or right mouse button',
      pad: 'A, or RB',
    });
    expect(rows.Aim?.keys).toBe('Mouse');
    expect(rows.Fire?.keys).toBe('Left mouse button');
    expect(rows['Use or pick up']?.keys).toBe('E');
    expect(everything(keys)).toContain('E opens the refit bay');
  });

  it('has a row for every action a player can bind', () => {
    const actions = controlRows(DEFAULT_BINDINGS).map(({ action }) => action);
    for (const wanted of ['Walk', 'Aim', 'Fire', 'Dash', 'Back part', 'Use or pick up', 'Codex']) {
      expect(actions).toContain(wanted);
    }
  });

  it('puts "a" or "an" before an enemy, and "the" before a boss', () => {
    expect(enemyName({ name: 'Ram', rank: 'common' })).toBe('a Ram');
    expect(enemyName({ name: 'Anvil', rank: 'common' })).toBe('an Anvil');
    expect(enemyName({ name: 'Loom', rank: 'boss' })).toBe('the Loom');
  });
});
