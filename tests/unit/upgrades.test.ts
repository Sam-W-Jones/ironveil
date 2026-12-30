import { describe, expect, it } from 'vitest';
import { loadBuiltInContent, parseContent, type Content } from '../../src/data/content';
import { isMade, isPlain, plainId } from '../../src/data/mods';
import { PartDefSchema, type PartDef, type PatternDef } from '../../src/data/schemas';
import {
  lackingUpgrades,
  makeUpgraded,
  remakeUpgraded,
  upgradedIds,
  type UpgradeSources,
} from '../../src/data/upgrades';
import { textOf } from '../../src/save/saves';
import { fitRefusal } from '../../src/sim/build';
import { madeOf } from '../../src/sim/madeParts';
import { resetContent } from '../../src/ui/changes';
import { ModFiles, type LooseUpgrade } from './modFiles';
import { STILL_LACKING } from './upgradeGaps';

type ArmPart = Extract<PartDef, { slot: 'arm' }>;

/** Parts with upgrades (Phase 12): that each is made whole from its plain or modified part, and only when asked for. */

const shipped = loadBuiltInContent();

const SLUG: LooseUpgrade = {
  ...{ id: 'testslug', part: 'missile-pod', name: 'Test slug', line: 'One round.' },
  set: { fireRate: 1, sound: { hz: 100 } },
  pattern: { bulletsPerVolley: 1, spreadDeg: 0, damage: 9, lifeMs: null },
};
const LOCK: LooseUpgrade = {
  ...{ id: 'testlock', part: 'cold-core', name: 'Test lock', line: 'It never locks.' },
  set: { heatPerPip: 40 },
};

/** The shipped content with these upgrades and no others. */
function withUpgrades(...upgrades: LooseUpgrade[]): Content {
  const files = new ModFiles();
  files.upgrades.splice(0, files.upgrades.length, ...structuredClone(upgrades));
  return parseContent(files.all());
}

const sources = ({ upgrades, mods, parts, patterns }: Content): UpgradeSources => ({
  ...{ defs: upgrades, mods, parts, patterns },
});

function armOf(content: Content, id: string): { arm: ArmPart; pattern: PatternDef } {
  const arm = content.parts.get(id);
  if (arm?.slot !== 'arm') throw new Error(`${id} is no arm`);
  return { arm, pattern: content.patterns.get(arm.patternId ?? '')! };
}

describe('the shipped upgrades', () => {
  it('are two for each part that may have any, but for those said to be lacking', () => {
    expect(lackingUpgrades(shipped.parts.values(), new Map(shipped.upgradesOf as never))).toEqual(
      STILL_LACKING,
    );
  });

  it('each make a part that keeps every rule, with each modifier too', () => {
    const from = sources(shipped);
    for (const id of upgradedIds(from)) {
      // It says why when it cannot.
      const { part } = makeUpgraded(id, from);
      expect(PartDefSchema.safeParse(part).success, id).toBe(true);
      expect(shipped.parts.get(id), id).toEqual(part);
    }
  });
});

describe('an upgraded part', () => {
  const content = withUpgrades(SLUG, LOCK);

  it('is the plain part with the upgrade laid over it, and a pattern of its own', () => {
    const plain = armOf(content, 'missile-pod');
    const { arm, pattern } = armOf(content, 'missile-pod^testslug');
    expect(arm).toEqual({
      ...plain.arm,
      ...{ id: 'missile-pod^testslug', base: 'missile-pod', upgrade: 'testslug', mod: undefined },
      ...{ name: 'Missile pod, test slug', patternId: 'missile-pod^testslug', fireRate: 1 },
      // As deep as it goes: the rest of the sound is as it was.
      sound: { ...plain.arm.sound, hz: 100 },
    });
    expect(pattern).toMatchObject({ bulletsPerVolley: 1, spreadDeg: 0, damage: 9 });
    // A null takes a field away.
    expect(plain.pattern.lifeMs).toBeGreaterThan(0);
    expect(pattern.lifeMs).toBeUndefined();
    expect(plain.arm.fireRate).not.toBe(1);
  });

  it('counts its modifier from what the upgrade made of it', () => {
    const { arm, pattern } = armOf(content, 'missile-pod+twin^testslug');
    const slug = armOf(content, 'missile-pod^testslug');
    expect(arm).toMatchObject({ mod: 'twin', upgrade: 'testslug', base: 'missile-pod' });
    expect(arm.name).toBe('Twin missile pod, test slug');
    expect(pattern.id).toBe('missile-pod+twin^testslug');
    expect(pattern.bulletsPerVolley).toBe(2);
    expect(arm.fireRate).toBeCloseTo((slug.arm.fireRate * 1.2) / 2, 2);
  });

  it('is there by its id, and in no list', () => {
    const fresh = withUpgrades(SLUG, LOCK);
    expect([...fresh.parts.keys()]).toEqual([...shipped.parts.keys()]);
    expect(fresh.parts.has('cold-core^testlock')).toBe(true);
    expect(fresh.parts.get('cold-core^testlock')).toBe(fresh.parts.get('cold-core^testlock'));
    expect([...fresh.parts.keys()]).toEqual([...shipped.parts.keys()]);
    expect([...fresh.patterns.keys()]).toEqual([...shipped.patterns.keys()]);
    expect(fresh.parts.size).toBe(shipped.parts.size);
  });

  it('has its pattern also when that is asked for first, as a saved bullet may', () => {
    const fresh = withUpgrades(SLUG);
    expect(fresh.patterns.get('missile-pod+twin^testslug')?.damage).toBe(9);
    expect(fresh.patterns.has('missile-pod^nope')).toBe(false);
  });

  it('is not there for a part it is not for, nor with a modifier the part cannot have', () => {
    for (const id of [
      ...['autocannon^testslug', 'missile-pod^nope', 'nope^testslug', 'cold-core+twin^testlock'],
      ...['missile-pod^testslug+twin', '^testslug', 'missile-pod^testslug^testslug'],
    ]) {
      expect(content.parts.has(id), id).toBe(false);
      expect(content.parts.get(id), id).toBeUndefined();
    }
  });

  it('counts as its plain part wherever parts are counted by kind', () => {
    const part = content.parts.get('missile-pod+twin^testslug')!;
    expect(plainId(part)).toBe('missile-pod');
    expect(isPlain(part)).toBe(false);
    expect(isMade({ id: part.id })).toBe(true);
    expect(madeOf(part.id)).toEqual({ plain: 'missile-pod', mod: 'twin', upgrade: 'testslug' });
    expect(madeOf('missile-pod')).toMatchObject({ plain: 'missile-pod', upgrade: undefined });
  });

  it('fits like any other', () => {
    const build = content.builds.get('start')!.slots;
    expect(fitRefusal(build, 'leftArm', 'missile-pod^testslug', content)).toBeNull();
    expect(fitRefusal(build, 'core', 'cold-core^testlock', content)).toBeNull();
  });
});

describe('an edit in the debug panel', () => {
  it('reaches the upgraded parts that are made, in place, and says which it could not reach', () => {
    const content = withUpgrades(SLUG, LOCK);
    const slug = content.parts.get('missile-pod^testslug')!;
    const plain = content.parts.get('missile-pod')!;
    plain.heatLoad = 7;
    expect(remakeUpgraded(content)).toEqual([]);
    expect(content.parts.get('missile-pod^testslug')).toBe(slug);
    expect(slug.heatLoad).toBe(7);
    content.upgrades.get('testslug')!.set.fireRate = -1;
    expect(remakeUpgraded(content)).toEqual(['missile-pod^testslug']);
    expect(slug).toMatchObject({ fireRate: 1 });
    resetContent(content, withUpgrades(SLUG, LOCK));
    expect(slug.heatLoad).toBe(plain.heatLoad);
    expect(slug.heatLoad).not.toBe(7);
  });
});

describe('the content a run was saved with', () => {
  it('is another when an upgrade is, and not when one has been made', () => {
    const content = withUpgrades(SLUG);
    const before = textOf(content);
    content.parts.get('missile-pod^testslug');
    expect(textOf(content)).toBe(before);
    expect(before).toContain('testslug');
    expect(textOf(withUpgrades({ ...SLUG, set: { fireRate: 2 } }))).not.toBe(before);
  });
});

describe('the files in src/data/upgrades', () => {
  const refused = (upgrade: Partial<LooseUpgrade>, why: RegExp): void =>
    expect(() => withUpgrades({ ...SLUG, ...upgrade })).toThrow(why);

  it('refuses an upgrade for no part, for a modified one and for a Veil-touched one', () => {
    refused({ part: 'nope' }, /which is no part/);
    refused({ part: 'missile-pod+twin' }, /which is no part/);
    refused({ part: 'null-core' }, /no Veil-touched part/);
  });

  it('refuses one that sets nothing or too much, a second of the same id, and a third for a part', () => {
    refused({ set: {}, pattern: {} }, /sets something/);
    refused({ part: 'cold-core', set: { takes: { head: 'arm' } }, pattern: {} }, /leaves the tier/);
    refused({ set: { tier: 'civil' } }, /leaves the tier/);
    // The bay has no room for more words than this in a small window.
    refused({ line: 'It does so much. '.repeat(6) }, /line/);
    refused({ name: 'A name that is too long' }, /name/);
    expect(() => withUpgrades(SLUG, SLUG)).toThrow(/"testslug" is used twice/);
    const [b, c] = ['testb', 'testc'].map((id) => ({ ...SLUG, id }));
    expect(() => withUpgrades(SLUG, b!, c!)).toThrow(/missile-pod has more than 2/);
  });

  it('says what is wrong with a part it cannot make, and leaves that part out', () => {
    const cases: [Partial<LooseUpgrade>, RegExp][] = [
      [{ set: { fireRate: 'fast' } }, /breaks the rules/],
      [{ set: { colour: 1 } }, /breaks the rules/],
      [{ pattern: { burst: 'nope' } }, /unknown pattern "nope"/],
      [{ part: 'cold-core' }, /fires none/],
      [{ set: { slot: 'arm' }, pattern: {} }, /changes nothing/],
    ];
    for (const [upgrade, why] of cases) {
      const content = withUpgrades({ ...SLUG, ...upgrade });
      const id = `${upgrade.part ?? 'missile-pod'}^testslug`;
      expect(() => makeUpgraded(id, sources(content))).toThrow(why);
      expect(content.parts.has(id)).toBe(false);
    }
  });
});
