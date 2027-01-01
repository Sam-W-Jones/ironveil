import { describe, expect, it } from 'vitest';
import {
  bayModel,
  canRemove,
  SLOT_LABEL,
  TIER_LINES,
  TIERS,
  type BayModel,
} from '../../src/bay/bayInfo';
import { gunDps } from '../../src/bay/gunDamage';
import { mechStats, putPart, SLOT_NAMES, type SlotName } from '../../src/sim/build';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { openRefit } from '../../src/sim/refit';
import { dropPart, placeOffer } from '../../src/sim/salvage';
import { step, type World } from '../../src/sim/world';
import { makeWorld } from './worlds';

/** A quiet room with these parts at the mech's feet, and the bay open on the first. */
function bay(...floor: string[]): World {
  const world = makeWorld(1, 0);
  for (const id of floor) dropPart(world.floor, id, world.player, false, world.tuning.salvage);
  expect(openRefit(world)).toBe(true);
  return world;
}

const press = (world: World, keys: Partial<PlayerInput>): void =>
  step(world, { ...NO_INPUT, ...keys });

/** The model, which must exist while the bay is open. */
function model(world: World): BayModel {
  const made = bayModel(world, world.content);
  if (!made) throw new Error('no model');
  return made;
}

/** Points the bay at a slot, showing the part fitted there. */
const pick = (world: World, slot: SlotName): void => press(world, { pickSlot: slot });

const total = (made: BayModel, id: string) => made.totals.find((t) => t.id === id)!;
const row = (made: BayModel, label: string) => made.rows.find((r) => r.label === label)!;

describe('bayModel', () => {
  it('is null while no bay is open, and plain data while one is', () => {
    const world = makeWorld(1, 0);
    expect(bayModel(world, world.content)).toBeNull();
    const open = bay('scattergun');
    // Structured clone refuses functions and class instances.
    expect(() => structuredClone(model(open))).not.toThrow();
  });

  it('does not change the world', () => {
    const world = bay('scattergun', 'hover-legs');
    const before = JSON.stringify([world.player.build, world.floor.items, world.refit]);
    bayModel(world, world.content);
    expect(JSON.stringify([world.player.build, world.floor.items, world.refit])).toBe(before);
  });

  it('lists the six slots with their labels, keys, parts and floor counts', () => {
    const world = bay('scattergun', 'beam-cutter', 'hover-legs');
    pick(world, 'leftArm');
    const { slots } = model(world);
    expect(slots.map((s) => s.slot)).toEqual([...SLOT_NAMES]);
    expect(slots.map((s) => s.label)).toEqual([
      'Core',
      'Legs',
      'Left arm',
      'Right arm',
      'Head',
      'Back',
    ]);
    expect(slots.map((s) => s.key)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(slots.map((s) => s.part)).toEqual([
      'Fission core',
      'Biped legs',
      'Autocannon',
      'Empty',
      'Empty',
      'Empty',
    ]);
    expect(slots.map((s) => s.onFloor)).toEqual([0, 1, 2, 2, 0, 0]);
    expect(slots.filter((s) => s.selected).map((s) => s.slot)).toEqual(['leftArm']);
    expect(slots.some((s) => s.offline)).toBe(false);
    expect(SLOT_LABEL.rightArm).toBe('Right arm');
  });

  it('marks a fitted part that is offline', () => {
    const world = bay('scattergun');
    world.player.armour.offline.leftArm = true;
    pick(world, 'leftArm');
    const made = model(world);
    expect(made.slots[2]?.offline).toBe(true);
    expect(made.slots[1]?.offline).toBe(false);
    expect(made.shown?.offline).toBe(true);
    expect(made.action.note).toMatch(/offline/i);
  });

  it('lists every tier the content has', () => {
    const made = model(bay('scattergun'));
    expect(made.tiers.map((t) => t.id)).toEqual([...TIERS]);
    expect(made.tiers.map((t) => t.label)).toEqual(['Civil', 'Military', 'Prototype', 'Veil']);
  });
});

describe('the part shown', () => {
  it('is the fitted part first, with its place in the list', () => {
    const world = bay('scattergun', 'beam-cutter');
    pick(world, 'leftArm');
    const { shown } = model(world);
    expect(shown).toMatchObject({
      partId: 'autocannon',
      name: 'Autocannon',
      tier: 'military',
      fitted: true,
      position: '01 / 03',
      index: 1,
      total: 3,
    });
    expect(shown?.description).toBe('Fires a steady stream of light rounds.');
  });

  it('follows browsing through the floor, and round', () => {
    const world = bay('scattergun', 'beam-cutter');
    pick(world, 'leftArm');
    press(world, { browse: 1 });
    expect(model(world).shown).toMatchObject({ partId: 'scattergun', position: '02 / 03' });
    press(world, { browse: 1 });
    expect(model(world).shown).toMatchObject({ partId: 'beam-cutter', position: '03 / 03' });
    expect(model(world).shown?.fitted).toBe(false);
    press(world, { browse: 1 });
    expect(model(world).shown).toMatchObject({ partId: 'autocannon', fitted: true });
  });

  it('is the first part on the floor for an empty slot', () => {
    const world = bay('scattergun');
    pick(world, 'rightArm');
    expect(model(world).shown).toMatchObject({
      partId: 'scattergun',
      fitted: false,
      position: '01 / 01',
    });
  });

  it('is null for an empty slot with nothing on the floor for it', () => {
    const world = bay('scattergun');
    pick(world, 'head');
    const made = model(world);
    expect(made.shown).toBeNull();
    expect(made.rows).toEqual([]);
    expect(made.action).toMatchObject({ enabled: false, label: 'EQUIP' });
    expect(made.canRemove).toBe(false);
    expect(made.totals).toHaveLength(6);
  });

  it('carries the offline mark of a part on the floor', () => {
    const world = makeWorld(1, 0);
    dropPart(world.floor, 'scattergun', world.player, true, world.tuning.salvage);
    openRefit(world);
    pick(world, 'rightArm');
    const made = model(world);
    expect(made.shown?.offline).toBe(true);
    expect(made.action).toMatchObject({ enabled: true });
    expect(made.action.note).toMatch(/offline/i);
  });
});

describe('the stat rows', () => {
  it('suit the kind of part, four or five of them', () => {
    const world = bay('hover-legs', 'overclocked-core', 'scanner', 'pulse', 'scattergun');
    const counts: Record<string, number> = {};
    for (const slot of SLOT_NAMES) {
      pick(world, slot);
      if (model(world).shown === null) press(world, { browse: 1 });
      const made = model(world);
      counts[slot] = made.rows.length;
      expect(made.rows.length).toBeGreaterThanOrEqual(4);
      expect(made.rows.length).toBeLessThanOrEqual(5);
    }
    expect(Object.keys(counts)).toHaveLength(6);
    pick(world, 'legs');
    expect(model(world).rows.map((r) => r.label)).toContain('Speed');
    pick(world, 'leftArm');
    expect(model(world).rows.map((r) => r.label)).toContain('Damage / s');
  });

  it('size each bar against the highest of its kind, and compare nothing for the fitted part', () => {
    const world = bay('scattergun');
    pick(world, 'legs');
    const made = model(world);
    // Sprint legs are the fastest legs: 265.
    expect(row(made, 'Speed')).toMatchObject({
      text: '220',
      fittedShare: null,
      change: null,
      delta: '',
    });
    expect(row(made, 'Speed').share).toBeCloseTo(220 / 265);
    for (const r of made.rows) {
      expect(r.share).toBeGreaterThanOrEqual(0);
      expect(r.share).toBeLessThanOrEqual(1);
    }
  });

  it('say better, worse and same against the fitted part', () => {
    const world = bay('hover-legs');
    pick(world, 'legs');
    press(world, { browse: 1 });
    const made = model(world);
    expect(made.shown?.partId).toBe('hover-legs');
    // Faster and a longer dash are better.
    expect(row(made, 'Speed')).toMatchObject({ text: '250', change: 'better', delta: '+30' });
    expect(row(made, 'Speed').fittedShare).toBeCloseTo(220 / 265);
    expect(row(made, 'Dash, px')).toMatchObject({ change: 'better', delta: '+90' });
    // It carries less, waits longer between dashes and draws more power, all worse.
    expect(row(made, 'Carry')).toMatchObject({ text: '10', change: 'worse', delta: '−2' });
    expect(row(made, 'Power draw')).toMatchObject({ change: 'worse', delta: '+1' });
    expect(row(made, 'Recharge, s')).toMatchObject({ text: '1.5', change: 'worse', delta: '+0.6' });
  });

  it('count a lower weight or heat as better', () => {
    const world = bay('beam-cutter');
    pick(world, 'leftArm');
    press(world, { browse: 1 });
    const made = model(world);
    expect(row(made, 'Weight')).toMatchObject({ text: '2', change: 'better', delta: '−1' });
    expect(row(made, 'Heat / s').change).toBe('worse');
    // 12 shots a second against 8, of one damage each.
    expect(row(made, 'Damage / s')).toMatchObject({ text: '12', change: 'better', delta: '+4' });
  });

  it('compare nothing when the slot is empty', () => {
    const world = bay('scattergun');
    pick(world, 'rightArm');
    for (const r of model(world).rows) expect(r).toMatchObject({ fittedShare: null, change: null });
  });

  it('work out damage a second from the pattern, the charge and an offline arm', () => {
    const content = makeWorld(1, 0).content;
    const arm = (id: string) => content.parts.get(id)!;
    const gun = (id: string, single = false) => {
      const part = arm(id);
      if (part.slot !== 'arm') throw new Error('not an arm');
      return {
        patternId: part.patternId,
        fireRate: part.fireRate,
        charge: part.charge ?? null,
        single,
      };
    };
    expect(gunDps(gun('autocannon'), content)).toBe(8);
    // Eight pellets a shot, two shots a second.
    expect(gunDps(gun('scattergun'), content)).toBe(16);
    expect(gunDps(gun('scattergun', true), content)).toBe(2);
    // One bolt of full damage, at the most shots a second.
    expect(gunDps(gun('charge-lance'), content)).toBe(21);
  });
});

describe('the equip button', () => {
  it('reads EQUIPPED for the fitted part', () => {
    const world = bay('scattergun');
    pick(world, 'leftArm');
    expect(model(world).action).toEqual({
      label: 'EQUIPPED',
      enabled: false,
      note: '',
      refused: false,
      refusal: '',
    });
  });

  it('works for a part that fits, and says what it replaces', () => {
    const world = bay('beam-cutter');
    pick(world, 'leftArm');
    press(world, { browse: 1 });
    expect(model(world).action).toEqual({
      label: 'EQUIP',
      enabled: true,
      note: 'Replaces Autocannon',
      refused: false,
      refusal: '',
    });
    pick(world, 'rightArm');
    expect(model(world).action).toMatchObject({ enabled: true, note: '' });
  });

  it('warns of a build with nothing to shoot with, as it is or as it would be', () => {
    const world = bay('bulwark-shield', 'scattergun');
    pick(world, 'leftArm');
    expect(model(world).action.note).toBe('');
    press(world, { browse: 1 });
    expect(model(world).action).toMatchObject({
      enabled: true,
      note: 'Replaces Autocannon  ·  No weapon',
    });
    press(world, { confirm: true });
    expect(model(world).action.note).toBe('No weapon');
    // On the other arm, a gun on the floor would mend that, once it is fitted.
    pick(world, 'rightArm');
    press(world, { browse: 1 });
    expect(model(world).shown!.partId).toBe('autocannon');
    expect(model(world).action.note).toBe('No weapon fitted');
    press(world, { confirm: true });
    expect(model(world).action.note).toBe('');
  });

  it('warns at once when you take your only weapon off', () => {
    const world = bay('scattergun');
    pick(world, 'leftArm');
    press(world, { remove: true });
    expect(world.player.build).toMatchObject({ leftArm: null, rightArm: null });
    // The bay goes on to show the gun it took off, which would do.
    expect(model(world).shown!.partId).toBe('autocannon');
    expect(model(world).action).toMatchObject({ label: 'EQUIP', note: 'No weapon fitted' });
  });

  it('knows that fins vent the heat a shield takes in', () => {
    const world = bay('scattergun');
    const { build } = world.player;
    putPart(build, 'back', 'razor-fins');
    putPart(build, 'leftArm', 'bulwark-shield');
    pick(world, 'back');
    expect(model(world).action.note).toBe('');
    // With no shield there is no heat to vent.
    putPart(build, 'leftArm', null);
    expect(model(world).action.note).toBe('No weapon');
  });

  it('says how much power is missing when the core cannot supply it', () => {
    const world = bay('scanner');
    const { build } = world.player;
    putPart(build, 'leftArm', 'charge-lance');
    putPart(build, 'rightArm', 'rotary-cannon');
    putPart(build, 'back', 'aegis-projector');
    pick(world, 'head');
    const made = model(world);
    // The core supplies 14. Legs 2 + lance 4 + rotary cannon 4 + aegis 3 + scanner 2 = 15.
    expect(made.action).toEqual({
      label: 'EQUIP',
      enabled: false,
      // The refusal has a row of its own, apart from the notes.
      note: '',
      refused: true,
      refusal: 'Needs 1 more power',
    });
    // The part is still previewed, so the totals show the power over its limit.
    expect(total(made, 'power')).toMatchObject({ text: '15', unit: '/ 14', over: true });
    // And the sim agrees: confirming fits nothing.
    press(world, { confirm: true });
    expect(world.player.build.head).toBeNull();
  });

  it('agrees with the sim for every part in every slot', () => {
    const ids = [
      'scattergun',
      'charge-lance',
      'scanner',
      'pulse',
      'hover-legs',
      'overclocked-core',
    ];
    for (const id of ids) {
      for (const slot of SLOT_NAMES) {
        const world = bay(id);
        pick(world, slot);
        if (model(world).shown?.partId !== id) press(world, { browse: 1 });
        const made = model(world);
        if (made.shown?.partId !== id) continue;
        const before = world.player.build[slot];
        press(world, { confirm: true });
        expect(world.player.build[slot] !== before, `${id} in ${slot}`).toBe(made.action.enabled);
      }
    }
  });
});

describe('canRemove', () => {
  it('follows the sim: arms, head and back when fitted, never the core or legs', () => {
    const world = bay('scattergun');
    const { build } = world.player;
    expect(canRemove(build, 'core')).toBe(false);
    expect(canRemove(build, 'legs')).toBe(false);
    expect(canRemove(build, 'leftArm')).toBe(true);
    expect(canRemove(build, 'rightArm')).toBe(false);
    expect(canRemove(build, 'head')).toBe(false);
  });

  it('is in the model for the part shown, and matches what X does', () => {
    for (const [slot, browse] of SLOT_NAMES.flatMap((it) => [[it, 0] as const, [it, 1] as const])) {
      const world = bay('scattergun');
      pick(world, slot);
      if (browse) press(world, { browse });
      const asked = model(world).canRemove;
      const before = world.player.build[slot];
      press(world, { remove: true });
      expect(world.player.build[slot] !== before).toBe(asked);
    }
  });
});

describe('the totals', () => {
  it('are six, in the order along the foot', () => {
    const made = model(bay('scattergun'));
    expect(made.totals.map((t) => t.id)).toEqual([
      'armour',
      'damage',
      'speed',
      'heat',
      'load',
      'power',
    ]);
    expect(made.totals.map((t) => t.label)).toEqual([
      'Armour',
      'Damage per second',
      'Speed',
      'Heat load',
      'Load',
      'Power',
    ]);
  });

  it('say pips, but one pip', () => {
    const world = bay('scattergun');
    const core = world.content.parts.get(world.player.build.core!)!;
    Object.assign(core, { pips: 1 });
    expect(total(model(world), 'armour')).toMatchObject({ text: '1', unit: 'pip' });
  });

  it('give the mech as it is, from the sim, with nothing to preview on the fitted part', () => {
    const world = bay('scattergun');
    pick(world, 'leftArm');
    const made = model(world);
    const stats = mechStats(world.player.build, world.content, world.tuning);
    expect(total(made, 'armour')).toMatchObject({ text: String(stats.armour.pips), unit: 'pips' });
    expect(total(made, 'damage').text).toBe('8');
    expect(total(made, 'speed')).toMatchObject({ text: '220', unit: 'px/s' });
    expect(total(made, 'heat')).toMatchObject({ text: '0', unit: '/ 100' });
    expect(total(made, 'load')).toMatchObject({ text: '7', unit: '/ 12' });
    expect(total(made, 'power')).toMatchObject({ text: '4', unit: '/ 14' });
    for (const t of made.totals) {
      expect(t).toMatchObject({ afterShare: null, change: 'same', delta: '', over: false });
      expect(t.share).toBeGreaterThanOrEqual(0);
      expect(t.share).toBeLessThanOrEqual(1);
    }
  });

  it('show the value with the part shown fitted, and whether that is better', () => {
    const world = bay('scattergun');
    pick(world, 'rightArm');
    const made = model(world);
    // A second arm: damage up, power and weight and load used up.
    expect(total(made, 'damage')).toMatchObject({ text: '24', change: 'better', delta: '+16' });
    expect(total(made, 'damage').afterShare).toBeGreaterThan(total(made, 'damage').share);
    expect(total(made, 'power')).toMatchObject({
      text: '7',
      unit: '/ 14',
      change: 'worse',
      delta: '+3',
    });
    expect(total(made, 'load')).toMatchObject({ text: '11', change: 'worse', delta: '+4' });
    expect(total(made, 'heat')).toMatchObject({ text: '8', change: 'worse', delta: '+8' });
    expect(total(made, 'speed').change).toBe('same');
    expect(total(made, 'armour').change).toBe('same');
  });

  it('flag load over what the legs carry', () => {
    const world = bay('hover-legs');
    const { build } = world.player;
    putPart(build, 'rightArm', 'scattergun');
    putPart(build, 'leftArm', 'charge-lance');
    // 4 + 4 + 6 = 14 over the biped legs' 12 already; hover legs carry 10.
    pick(world, 'legs');
    press(world, { browse: 1 });
    const made = model(world);
    expect(total(made, 'load')).toMatchObject({ text: '14', unit: '/ 10', over: true });
    // Over the limit slows the walk: the speed shown is the sim's own, not the legs' 250.
    const slowed = mechStats(
      { ...world.player.build, legs: 'hover-legs' },
      world.content,
      world.tuning,
    );
    expect(total(made, 'speed').text).toBe(String(Math.round(slowed.player.moveSpeed)));
    expect(slowed.player.moveSpeed).toBeLessThan(250);
  });

  it('show a change of limit when the value stays', () => {
    const world = bay('overclocked-core');
    pick(world, 'core');
    press(world, { browse: 1 });
    const made = model(world);
    expect(total(made, 'armour')).toMatchObject({ text: '2', change: 'worse', delta: '−1' });
    expect(total(made, 'power').unit).toBe('/ 20');
    expect(total(made, 'heat').unit).toBe('/ 150');
    expect(total(made, 'heat').delta).toBe('+30');
  });

  it('follow an equip', () => {
    const world = bay('beam-cutter');
    pick(world, 'rightArm');
    expect(total(model(world), 'damage').text).toBe('20');
    press(world, { confirm: true });
    const after = model(world);
    expect(total(after, 'damage')).toMatchObject({ text: '20', change: 'same' });
    expect(after.slots[3]?.part).toBe('Beam cutter');
  });
});

describe('what the bay explains', () => {
  it('gives each tier a line, for the part shown', () => {
    const world = bay('scattergun', 'charge-lance');
    pick(world, 'leftArm');
    press(world, { browse: 1 });
    const lines = new Set<string>();
    for (const tier of TIERS) {
      expect(TIER_LINES[tier], tier).toBeTruthy();
      lines.add(TIER_LINES[tier] ?? '');
    }
    expect(lines.size).toBe(TIERS.length);
    expect(model(world).shown?.tierLine).toBe(TIER_LINES[model(world).shown!.tier]);
  });

  it('says what being over the weight limit costs, in numbers', () => {
    const world = bay('siege-mortar');
    const { build } = world.player;
    putPart(build, 'rightArm', 'rotary-cannon');
    putPart(build, 'back', 'vector-jets');
    pick(world, 'leftArm');
    press(world, { browse: 1 });
    const load = total(model(world), 'load');
    expect(load.over).toBe(true);
    const slower = mechStats(
      { ...build, leftArm: 'siege-mortar' },
      world.content,
      world.tuning,
    ).speedShare;
    expect(load.cost).toBe(`Load over the limit: ${Math.round((1 - slower) * 100)}% slower`);
    // Nothing is said while the mech is within its limit.
    expect(total(model(bay('scattergun')), 'load').cost).toBe('');
  });

  it("counts a salvage bay's offers, and marks which parts they are", () => {
    const world = makeWorld(1, 0);
    expect(model(bay('scattergun')).offers).toBe('');
    const stands = [
      { x: 100, y: 100 },
      { x: 200, y: 100 },
      { x: 300, y: 100 },
    ];
    for (const [i, id] of ['beam-cutter', 'scanner', 'pulse'].entries()) {
      placeOffer(world.floor, id, stands[i]!);
    }
    dropPart(world.floor, 'scattergun', world.player, false, world.tuning.salvage);
    const made = model(bayOn(world));
    expect(made.offers).toBe('Take one of three');
    // The slots that take each offer say so: both arms take the cutter, and the loose gun is no offer.
    expect(made.slots.map((slot) => slot.offered)).toEqual([0, 0, 1, 1, 1, 1]);
    expect(made.slots.map((slot) => slot.onFloor)).toEqual([0, 0, 2, 2, 1, 1]);
    // Fitting one takes the other offers away, so the line goes with them.
    pick(world, 'head');
    press(world, { confirm: true });
    expect(model(world).offers).toBe('');
  });

  it('has a number for what each strange part does, which no part without it has', () => {
    const rows: Record<string, string> = {
      ...{ 'held-breath': 'Held to, %', 'lean-core': 'Heat a miss', weightless: 'Ram damage' },
      ...{ orrery: 'Circling', sinkhole: 'Draws in, px', 'borrowed-hand': 'Blast, px' },
      ...{ intake: 'Holds', afterthought: 'Turn, °/s', 'opposite-number': 'Its damage, %' },
    };
    for (const [id, label] of Object.entries(rows)) {
      const made = model(bay(id));
      expect(row(made, label)?.text, id).toMatch(/\d/);
    }
    expect(row(model(bay('scattergun')), 'Circling')).toBeUndefined();
  });

  it('says what goes with an offer by how many there are: an elite room has two', () => {
    const seen = (ids: readonly string[]) => {
      const world = makeWorld(1, 0);
      const { x, y } = world.player;
      ids.forEach((id, i) => placeOffer(world.floor, id, { x: x + i * 60, y }));
      const { offers, action } = model(bayOn(world));
      return [offers, action.note];
    };
    expect(seen(['scanner', 'pulse', 'beam-cutter'])).toEqual([
      'Take one of three',
      'The other offers go',
    ]);
    expect(seen(['scanner', 'pulse'])).toEqual(['Take one of two', 'The other offer goes']);
    expect(seen(['scanner'])).toEqual(['Take the part on offer', '']);
  });
});

/** Opens the bay on the first part on the floor. */
function bayOn(world: World): World {
  expect(openRefit(world)).toBe(true);
  return world;
}
