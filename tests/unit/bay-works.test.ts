import { describe, expect, it } from 'vitest';
import { bayModel, type BayModel } from '../../src/bay/bayInfo';
import { defaultTuning } from '../../src/config/tuning';
import { putPart } from '../../src/sim/build';
import { dropPart } from '../../src/sim/salvage';
import { statsOf, type World } from '../../src/sim/world';
import { press } from './runWorlds';
import { openOn, quietRoom } from './worksRoom';
import { makeWorld } from './worlds';

/** What the refit bay says of scrap and upgrades (Phase 12). */

const model = (world: World): BayModel => bayModel(world, world.content)!;

const { upgradeCost: cost } = defaultTuning().scrap;

/** The bay open on what you wear in the left arm, the autocannon, with this much scrap. */
function onArm(scrap: number): World {
  const world = quietRoom(scrap);
  press(world, { interact: true });
  press(world, { pickSlot: 'leftArm' });
  return world;
}

describe('the works in the bay', () => {
  it('are only there in a run', () => {
    const world = makeWorld(1, 0);
    dropPart(world.floor, 'scattergun', world.player, false, world.tuning.salvage);
    press(world, { interact: true });
    expect(model(world).works).toBeNull();
  });

  it('say what you have, what each upgrade does and what it costs', () => {
    expect(model(onArm(cost + 5)).works).toEqual({
      scrap: cost + 5,
      // It is on the mech, so it cannot be stripped.
      strip: null,
      choices: [
        { name: 'Test', line: 'A test.', note: `${cost} scrap`, enabled: true, asked: false },
        { name: 'Test', line: 'A test.', note: `${cost} scrap`, enabled: true, asked: false },
      ],
      ...{ made: null, none: '', said: '' },
    });
  });

  it('say how much scrap or power is lacking', () => {
    const poor = model(onArm(1)).works!.choices[0]!;
    expect(poor).toMatchObject({ enabled: false, note: `${cost} scrap, ${cost - 1} short` });
    // The tracker's test upgrade draws 40.
    const world = quietRoom(cost + 5);
    putPart(world.player.build, 'head', 'tracker');
    press(world, { interact: true });
    press(world, { pickSlot: 'head' });
    const { powerDraw, powerSupply } = statsOf(world).budget;
    const short = powerDraw - 2 + 40 - powerSupply;
    expect(model(world).works!.choices[0]).toMatchObject({
      enabled: false,
      note: `${cost} scrap, ${short} power short`,
    });
  });

  it('ask for a second press, and show the numbers it would come to', () => {
    const world = onArm(cost + 5);
    const before = model(world);
    press(world, { upgrade: 0 });
    const { works, rows, totals, shown } = model(world);
    expect(works!.choices.map(({ asked }) => asked)).toEqual([true, false]);
    expect(works!.choices[0]!.note).toBe(`Press again: ${cost} scrap`);
    expect(works!.said).toBe(`Press again to make Test for ${cost} scrap.`);
    // The test upgrade fires three a second, not eight. Nothing is made yet.
    const damage = (rows: BayModel['rows']) => rows.find(({ label }) => label === 'Damage / s')!;
    expect(damage(before.rows).delta).toBe('');
    expect(damage(rows)).toMatchObject({ change: 'worse', delta: '−5' });
    expect(totals.find(({ id }) => id === 'damage')).toMatchObject({ delta: '−5' });
    expect(shown).toMatchObject({ partId: 'autocannon', upgraded: false });
    press(world, { upgrade: 0 });
    expect(model(world)).toMatchObject({
      shown: { partId: 'autocannon^testa', name: 'Autocannon', upgraded: true },
      works: {
        ...{ scrap: 5, choices: [], none: '', said: 'Autocannon has Test.' },
        made: { name: 'Test', line: 'A test.' },
      },
    });
    expect(damage(model(world).rows).text).toBe('3');
  });

  it('strip a part from the floor, once asked twice', () => {
    const world = quietRoom(2);
    openOn(world, 'scattergun');
    expect(model(world).works!.strip).toEqual({ text: 'Strip for 1 scrap', asked: false });
    press(world, { strip: true });
    expect(model(world).works).toMatchObject({
      strip: { text: 'Press again: 1 scrap', asked: true },
      said: 'Press again to strip Scattergun for 1 scrap.',
    });
    press(world, { strip: true });
    expect(model(world).works).toMatchObject({ scrap: 3, strip: null });
  });

  it('say why there is nothing to choose, and nothing of an empty slot', () => {
    const world = quietRoom(9);
    openOn(world, 'null-core');
    expect(model(world).works!.none).toBe('A Veil-touched part takes no upgrades.');
    press(world, { pickSlot: 'legs' });
    expect(model(world).works!.none).toBe('It has no upgrades.');
    press(world, { pickSlot: 'back' });
    expect(model(world).works).toMatchObject({ scrap: 9, strip: null, choices: [], none: '' });
  });
});

describe('an upgraded part in the bay', () => {
  it('is marked in its slot and beside its modifier, under its shorter name', () => {
    const world = quietRoom();
    putPart(world.player.build, 'leftArm', 'autocannon+twin^testa');
    const item = openOn(world, 'autocannon^testb');
    const { slots, shown, action } = model(world);
    expect(slots[2]).toMatchObject({ part: 'Twin autocannon', modified: true, upgraded: true });
    expect(slots[3]).toMatchObject({ part: 'Empty', modified: false, upgraded: false });
    expect(shown).toMatchObject({ partId: item.partId, name: 'Autocannon', upgraded: true });
    press(world, { pickSlot: 'leftArm' });
    expect(model(world).shown!.mod!.name).toBe('Twin');
    press(world, { browse: 1 });
    expect(model(world).action.note).toBe('Replaces Twin autocannon');
    expect(action.label).toBe('EQUIP');
  });
});
