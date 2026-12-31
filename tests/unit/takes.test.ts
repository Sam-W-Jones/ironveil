import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { bayModel } from '../../src/bay/bayInfo';
import { defaultTuning } from '../../src/config/tuning';
import { parseContent } from '../../src/data/content';
import { Mech } from '../../src/models/mech';
import { placeOutlet } from '../../src/models/part';
import { abilitiesOf } from '../../src/sim/abilities';
import { armMount } from '../../src/sim/arms';
import {
  buildWith,
  fitPart,
  fitRefusal,
  mechStats,
  slotKinds,
  type Build,
} from '../../src/sim/build';
import { spawnBullet } from '../../src/sim/bullets';
import { lootOf, pickFrom } from '../../src/sim/loot';
import { NO_INPUT } from '../../src/sim/player';
import { payPrize } from '../../src/sim/prizes';
import { firstPick, partsFor } from '../../src/sim/refit';
import { dropPart } from '../../src/sim/salvage';
import { GEAR_SLOTS } from '../../src/sim/slots';
import { resumeRun, takeSnapshot } from '../../src/sim/snapshot';
import { createWorld, step, statsOf, type World } from '../../src/sim/world';
import { wearOf } from '../../src/stage/wear';
import { ModFiles } from './modFiles';
import { oddBuild, oddContent } from './oddCores';
import { press } from './runWorlds';

/** What each slot takes is the core's to say (Phase 12). */

const content = oddContent();
const FOUR = oddBuild(content, 'four', {
  ...{ leftArm: 'autocannon', rightArm: 'autocannon', head: 'autocannon', back: 'autocannon' },
});
const THREE = oddBuild(content, 'three', {
  ...{ leftArm: 'autocannon', rightArm: 'pulse', head: 'aegis-projector', back: 'stillness' },
});

function worldOf(build: Build, mode: 'run' | 'sandbox' = 'sandbox'): World {
  const world = createWorld({ seed: 4, tuning: defaultTuning(), content, mode, build });
  if (mode === 'sandbox') world.tuning.enemies.respawnMs = 1e9;
  return world;
}

describe('a core that says what each slot takes', () => {
  it('is asked what fits', () => {
    expect(slotKinds(FOUR, content.parts)).toMatchObject({ rightArm: 'arm', head: 'arm' });
    expect(fitRefusal(FOUR, 'head', 'scanner', content)).toBe('kind');
    expect(fitRefusal(FOUR, 'back', 'pulse', content)).toBe('kind');
    expect(fitRefusal(FOUR, 'back', 'beam-cutter', content)).toBeNull();
    expect(fitRefusal(THREE, 'rightArm', 'autocannon', content)).toBe('kind');
    expect(fitRefusal(THREE, 'rightArm', 'razor-fins', content)).toBeNull();
  });

  it('may only put an arm or a back part in the place of an arm, a head or a back part', () => {
    const files = new ModFiles();
    const core = files.parts.find(({ slot }) => slot === 'core')!;
    for (const takes of [{ core: 'arm' }, { legs: 'arm' }, { leftArm: 'head' }]) {
      core['takes'] = takes;
      expect(() => parseContent(files.all())).toThrow(/parts.json/);
    }
  });

  it('is what a build in the file has to go by', () => {
    const files = new ModFiles();
    files.parts.find(({ id }) => id === 'fission-core')!['takes'] = { leftArm: 'back' };
    expect(() => parseContent(files.all())).toThrow(/leftArm takes a part of kind "back"/);
  });
});

describe('an arm in place of the head, and one on the back', () => {
  it('fire on the one trigger, each from its own place, into the one heat', () => {
    const world = worldOf(FOUR);
    const { player } = world;
    player.aim = 0;
    step(world, { ...NO_INPUT, fire: true });
    expect(world.playerBullets.count).toBe(4);
    expect(world.tally.armShots).toEqual({ leftArm: 1, rightArm: 1, head: 1, back: 1 });
    expect(player.weapon.heat.value).toBe(16);
    const { arms } = world.tuning;
    const at = GEAR_SLOTS.map((slot) => {
      const { x, y } = armMount(player, slot, arms);
      return [x - player.x, y - player.y];
    });
    expect(at).toEqual([
      [0, -arms.spread],
      [0, arms.spread],
      [arms.headAhead, 0],
      [-arms.backBehind, 0],
    ]);
  });

  it('go offline alone, and are empty without a part', () => {
    const tuning = defaultTuning();
    const offline = {
      ...{ core: false, legs: false, leftArm: false, rightArm: false, head: true, back: false },
    };
    const { guns, scanner } = mechStats(FOUR, content, tuning, offline);
    expect(guns.head).toMatchObject({ single: true });
    expect(guns.back).toMatchObject({ single: false });
    expect(scanner).toBeNull();
    expect(mechStats({ ...FOUR, head: null }, content, tuning).guns.head).toBeNull();
  });
});

describe('more than one back part', () => {
  it('all answer Q, and each recharges by itself', () => {
    const world = worldOf(THREE);
    const now = () =>
      abilitiesOf(world.player, statsOf(world)).map(({ slot, kind, active }) => [
        ...[slot, kind, active],
      ]);
    expect(now()).toEqual([
      ['rightArm', 'pulse', false],
      ['head', 'aegis', false],
      ['back', 'stillness', false],
    ]);
    step(world, { ...NO_INPUT, ability: true });
    expect(now()).toEqual([
      ['rightArm', 'pulse', false],
      ['head', 'aegis', true],
      ['back', 'stillness', true],
    ]);
    expect(world.tally).toMatchObject({ pulses: 1, aegisRaised: 1, stills: 1 });
    // The pulse is back first, and works again while the stillness still recharges.
    for (let i = 0; i < 480; i++) step(world, NO_INPUT);
    step(world, { ...NO_INPUT, ability: true });
    expect(world.tally).toMatchObject({ pulses: 2, stills: 1 });
  });

  it('an aegis takes the hit wherever it is worn', () => {
    const world = worldOf(THREE);
    world.invulnerable = false;
    step(world, { ...NO_INPUT, ability: true });
    const { x, y } = world.player;
    spawnBullet(world.enemyBullets, x, y, 0, 10, 8);
    step(world, NO_INPUT);
    expect(world.tally).toMatchObject({ aegisBroken: 1, playerHits: 0 });
  });
});

describe('taking such a core out', () => {
  it('puts what no longer fits on the floor, offline if it was', () => {
    const world = worldOf(FOUR, 'run');
    world.player.armour.offline.back = true;
    const core = dropPart(world.floor, 'fission-core', world.player, false, world.tuning.salvage);
    press(world, { interact: true });
    expect(world.refit).toMatchObject({ selected: 'core', salvageId: core.id });
    press(world, { confirm: true });
    const { build, armour } = world.player;
    expect(build).toMatchObject({ core: 'fission-core', leftArm: 'autocannon' });
    expect([build.head, build.back]).toEqual([null, null]);
    expect(armour.offline).toMatchObject({ head: false, back: false });
    expect(world.floor.items.map(({ partId, offline }) => [partId, offline])).toEqual([
      ['four', false],
      ['autocannon', false],
      ['autocannon', true],
    ]);
  });

  it('counts only what stays against the new core’s power', () => {
    const small = { ...content.parts.get('fission-core')!, id: 'small', powerSupply: 6 } as const;
    const own = { ...content, parts: new Map([...content.parts, ['small', small]]) } as never;
    // The legs draw 2, four guns 8, and the two that stay 4.
    expect(fitRefusal(FOUR, 'core', 'small', own)).toBeNull();
    expect(buildWith(FOUR, 'core', 'small', own)).toMatchObject({ head: null, back: null });
  });

  it('empties those slots when the debug panel does it', () => {
    const build = { ...THREE };
    expect(fitPart(build, 'core', 'fission-core', content)).toBe(true);
    expect(build).toMatchObject({ leftArm: 'autocannon', rightArm: null, back: 'stillness' });
    expect(build.head).toBeNull();
  });
});

describe('what goes by the slots', () => {
  it('the bay picks a slot that takes the part, and lists what the slot takes', () => {
    const build = { ...FOUR, back: null };
    expect(firstPick(build, 'siege-mortar', content)).toBe('leftArm');
    // No slot takes a head: it is shown under the head, so you can see why.
    expect(firstPick(build, 'scanner', content)).toBe('head');
    const world = worldOf(FOUR);
    dropPart(world.floor, 'siege-mortar', world.player, false, world.tuning.salvage);
    dropPart(world.floor, 'scanner', world.player, false, world.tuning.salvage);
    expect(partsFor(world, 'back').map(({ partId }) => partId)).toEqual(['siege-mortar']);
    // And the head no slot takes is listed under the head, after what goes there.
    expect(partsFor(world, 'head').map(({ partId }) => partId)).toEqual([
      'siege-mortar',
      'scanner',
    ]);
  });

  it('a part no slot takes can be browsed to and stripped, but not fitted', () => {
    const world = worldOf(FOUR, 'run');
    for (const id of ['siege-mortar', 'scanner', 'pulse']) {
      dropPart(world.floor, id, world.player, false, world.tuning.salvage);
    }
    press(world, { interact: true });
    const build = { ...world.player.build };
    for (const [slot, id] of [
      ['head', 'scanner'],
      ['back', 'pulse'],
    ] as const) {
      press(world, { pickSlot: slot });
      const shown = () => bayModel(world, content)!.shown!;
      for (let i = 0; i < 5 && shown().partId !== id; i++) press(world, { browse: 1 });
      // The fitted arm, the mortar, and then the part that has no slot.
      expect(shown()).toMatchObject({ partId: id, position: '03 / 03' });
      const { action, totals } = bayModel(world, content)!;
      expect(action).toMatchObject({ enabled: false, refusal: 'Your core has no slot for it.' });
      expect(totals.every(({ afterShare }) => afterShare === null)).toBe(true);
      press(world, { confirm: true });
      expect(world.player.build).toEqual(build);
      const { scrap } = world.run!;
      press(world, { strip: true });
      press(world, { strip: true });
      expect(world.run!.scrap).toBeGreaterThan(scrap);
    }
    expect(world.floor.items.map(({ partId }) => partId)).toEqual(['siege-mortar']);
  });

  it('nothing drops that no slot takes, but a sign still pays what it promised', () => {
    const world = worldOf(FOUR, 'run');
    const run = world.run!;
    const kinds = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const id = pickFrom(world, run, 'boss', null);
      kinds.add(content.parts.get(id!)!.slot);
    }
    expect([...kinds].sort()).toEqual(['arm', 'core', 'legs']);
    expect(lootOf(world, run).boss).toBeDefined();
    const room = run.map.rooms[run.roomId] as { prize: string | null };
    room.prize = 'systems';
    payPrize(world, run, statsOf(world), world.player);
    const paid = content.parts.get(world.floor.items[0].partId)!;
    expect(['head', 'back']).toContain(paid.slot);
  });

  it('a run is saved and taken up again with all of it at work', () => {
    const world = worldOf(THREE, 'run');
    step(world, { ...NO_INPUT, ability: true, fire: true });
    for (let i = 0; i < 90; i++) step(world, NO_INPUT);
    const stored = JSON.parse(JSON.stringify(takeSnapshot(world))) as never;
    const again = resumeRun({ tuning: defaultTuning(), content, invulnerable: false }, stored);
    expect(again.player.backs).toEqual(world.player.backs);
    expect(again.player.weapon).toEqual(world.player.weapon);
    for (const each of [world, again]) {
      for (let i = 0; i < 400; i++) step(each, { ...NO_INPUT, ability: i % 100 === 0 });
    }
    expect(again.player).toEqual(world.player);
  });
});

describe('the body of such a mech', () => {
  it('has an arm on its back and one in place of its head, and both point where it aims', () => {
    const wear = wearOf(FOUR, content);
    expect(wear).toMatchObject({ back: null, neck: 'needle-carbine', rack: 'needle-carbine' });
    expect(wear.body.headless).toBe(true);
    const mech = new Mech(wear, { decals: false });
    const { motion, root } = mech.rig;
    motion.twist = 0.8;
    mech.pose(0);
    root.updateMatrixWorld(true);
    for (const slot of ['head', 'back'] as const) {
      const part = mech.partIn(slot)!;
      const from = new Vector3();
      const way = new Vector3();
      placeOutlet(part.muzzles[0], from, way);
      // Within the few degrees the trunk sways.
      expect(Math.atan2(way.x, way.z), slot).toBeCloseTo(0.8, 0);
      expect(from.y).toBeGreaterThan(5);
      expect(mech.skinOf(slot)).toBe(part.skin);
    }
  });

  it('carries a back part on an arm’s shoulder, and in place of its head', () => {
    const wear = wearOf(THREE, content);
    expect(wear.right).toEqual({ form: 'sensor-mast', mount: 'shoulder' });
    expect(wear).toMatchObject({ neck: 'aegis-projector', back: 'atlas-boosters' });
    const mech = new Mech(wear, { decals: false });
    expect(mech.holds('right')).toBe(false);
    expect(mech.partIn('head')).not.toBeNull();
  });
});
