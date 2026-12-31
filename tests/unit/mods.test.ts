import { describe, expect, it } from 'vitest';
import { loadBuiltInContent, parseContent, type Content } from '../../src/data/content';
import { isMade, isPlain, plainId } from '../../src/data/mods';
import type { ModDef, PartDef } from '../../src/data/schemas';
import { budgetOf, powerLeft } from '../../src/sim/budget';
import { fitRefusal, fittedParts, mechStats, putPart, type Build } from '../../src/sim/build';
import { isMelee } from '../../src/sim/meleeStats';
import { statsOf, step } from '../../src/sim/world';
import { defaultTuning } from '../../src/config/tuning';
import { ModFiles } from './modFiles';
import { addTarget, fitted, right, triggerHeld } from './shootingRange';

/** Parts with modifiers (Phase 10): that every part parseContent makes is whole, fits, works, and tells the truth. */

const content = loadBuiltInContent();
const made = [...content.parts.values()].filter((part) => part.base !== undefined);
const modOf = (part: PartDef): ModDef => content.mods.get(part.mod!)!;
const baseOf = (part: PartDef): PartDef => content.parts.get(part.base!)!;

describe('the parts made from modifiers', () => {
  it('are an ordinary part each, made from the plain one, after all the plain ones', () => {
    expect(made.length).toBeGreaterThan(20);
    const first = [...content.parts.values()].findIndex((part) => !isPlain(part));
    for (const part of [...content.parts.values()].slice(first)) expect(isPlain(part)).toBe(false);
    for (const part of made) {
      const base = baseOf(part);
      const mod = modOf(part);
      expect(part.id, part.id).toBe(`${base.id}+${mod.id}`);
      expect(part.name).toBe(
        `${mod.name} ${base.name.charAt(0).toLowerCase()}${base.name.slice(1)}`,
      );
      expect(isPlain(base)).toBe(true);
      expect(plainId(part)).toBe(base.id);
      expect(part).toMatchObject({
        slot: base.slot,
        tier: base.tier,
        description: base.description,
      });
      expect(part.model).toEqual(base.model);
      if (part.slot === 'arm' && base.slot === 'arm') expect(part.sound).toEqual(base.sound);
    }
  });

  it('have one modifier each, and only military and prototype parts have any', () => {
    for (const part of made) {
      expect(part.id.split('+'), part.id).toHaveLength(2);
      expect(['military', 'prototype'], part.id).toContain(part.tier);
      expect(part.exposure).toBe(0);
    }
    for (const base of content.parts.values()) {
      if (base.tier === 'civil' || base.tier === 'veil') {
        expect(content.variants.get(base.id) ?? [], base.id).toEqual([]);
      }
    }
  });

  it('are made for the kinds of part each modifier is for, and not for the pairs it skips', () => {
    for (const mod of content.mods.values()) {
      for (const part of made.filter((p) => p.mod === mod.id)) {
        expect(mod.slots).toContain(part.slot);
        expect(mod.skip.map((s) => s.part)).not.toContain(part.base);
      }
      for (const { part, why } of mod.skip) {
        expect(why.length, `${mod.id} ${part}`).toBeGreaterThan(10);
        expect(content.parts.has(`${part}+${mod.id}`)).toBe(false);
      }
    }
    for (const part of made) {
      if (part.mod === 'quick') expect(part.slot).toBe('back');
      if (part.mod === 'plated') expect(part.slot).toBe('core');
      if (part.mod === 'chained') expect(part.slot).toBe('legs');
    }
  });

  it('give each gun a pattern of its own, and leave the plain one as it was', () => {
    const plain = loadBuiltInContent();
    for (const part of made) {
      if (part.slot !== 'arm' || part.patternId === undefined) continue;
      const base = baseOf(part);
      if (base.slot !== 'arm') throw new Error('not an arm');
      expect(part.patternId).toBe(`${base.patternId}+${part.mod}`);
      expect(content.patterns.get(part.patternId)!.id).toBe(part.patternId);
      expect(content.patterns.get(base.patternId!)).toEqual(plain.patterns.get(base.patternId!));
    }
  });

  it('make a pair of side by side bullets of a lone bullet, and one more of a fan', () => {
    const [autocannon, pod] = ['autocannon', 'missile-pod'].map((id) => {
      const part = content.parts.get(`${id}+twin`)!;
      if (part.slot !== 'arm') throw new Error('not an arm');
      return content.patterns.get(part.patternId!)!;
    });
    expect(autocannon).toMatchObject({ bulletsPerVolley: 2, spreadDeg: 0, wall: { gap: 0 } });
    expect(pod!.bulletsPerVolley).toBe(5);
    expect(pod!.wall).toBeUndefined();
  });
});

describe('every modified part', () => {
  /** The best core there is and the plainest legs, for a build that has room for anything. */
  const roomy = (slots: Partial<Build>): Build => ({
    core: 'overclocked-core',
    legs: 'biped-legs',
    leftArm: null,
    rightArm: null,
    head: null,
    back: null,
    ...slots,
  });
  const into = (part: PartDef): Build => {
    const slot = part.slot === 'arm' ? 'leftArm' : part.slot;
    return roomy({ [slot]: part.id });
  };

  it.each(made.map((part) => [part.id, part] as const))(
    '%s fits its slot and its power',
    (_, part) => {
      const build = into(part);
      const slot = part.slot === 'arm' ? 'leftArm' : part.slot;
      expect(fitRefusal(roomy({}), slot, part.id, content)).toBeNull();
      expect(powerLeft(budgetOf(fittedParts(build, content.parts)))).toBeGreaterThanOrEqual(0);
      // It draws no more than any plain part of its kind with the same core could.
      const most = Math.max(
        ...[...content.parts.values()]
          .filter((p) => p.slot === part.slot && isPlain(p))
          .map((p) => ('powerDraw' in p ? p.powerDraw : 0)),
      );
      expect('powerDraw' in part ? part.powerDraw : 0).toBeLessThanOrEqual(most + 1);
      expect(() => mechStats(build, content, defaultTuning())).not.toThrow();
    },
  );

  it.each(made.map((part) => [part.id, part] as const))('%s works', (_, part) => {
    const slot = part.slot === 'arm' ? 'leftArm' : part.slot;
    const world = fitted({ core: 'overclocked-core' }, 3);
    putPart(world.player.build, slot, part.id);
    world.enemies.length = 0;
    // A melee arm has to be near what it strikes.
    const melee = part.slot === 'arm' && isMelee(part);
    const target = addTarget(world, melee ? 60 : 150, 1e6);
    const stats = statsOf(world);
    if (part.slot === 'arm') {
      // A charged arm fires when the trigger is let go.
      for (let i = 0; i < 90; i++) step(world, right(world, triggerHeld(world)));
      expect(world.tally.armShots.leftArm, part.id).toBeGreaterThan(0);
      if (part.patternId !== undefined || melee) expect(target.harm, part.id).toBeGreaterThan(0);
    } else if (part.slot === 'legs') {
      step(world, { ...right(world, false), dash: true, moveX: 1 });
      expect(world.tally.dashes, part.id).toBe(1);
      expect(stats.dash.charges).toBe(part.dash.charges);
    } else if (part.slot === 'back') {
      // A vent has heat to shed.
      world.player.weapon.heat.value = 60;
      // A rush has an enemy to go for.
      step(world, { ...right(world, false), ability: true });
      const { pulses, vents, aegisRaised, stills, rushes } = world.tally;
      const used = pulses + vents + aegisRaised + stills + rushes;
      expect(used, part.id).toBe(1);
    } else if (part.slot === 'core') {
      expect(stats.armour.pips).toBe(part.pips);
    }
  });
});

describe('what a modifier says', () => {
  /** Every number a line gives, with "one" to "three" as words. */
  const numbers = (line: string): number[] => [
    ...(line.match(/\d+(?:\.\d+)?/g) ?? []).map(Number),
    ...(line.toLowerCase().match(/\b(one|two|three)\b/g) ?? []).map((word) =>
      ['', 'one', 'two', 'three'].indexOf(word),
    ),
  ];
  const percent = (share: number): number => Math.round(Math.abs(share - 1) * 100);

  /** The numbers the effects of a modifier ask its line to give. */
  const told = (mod: ModDef): number[] =>
    mod.effects.flatMap((effect) => {
      const gives = [effect.add !== undefined ? Math.abs(effect.add) : percent(effect.mul ?? 1)];
      if (effect.stat === 'bullets')
        gives.push(percent(effect.pace ?? 1), percent(effect.heat ?? 1));
      return gives.filter((n) => n > 0);
    });

  it.each([...content.mods.values()].map((mod) => [mod.id, mod] as const))(
    '%s: its line gives every number its effects have, and no other',
    (_, mod) => {
      expect(numbers(mod.line).sort((a, b) => a - b)).toEqual(told(mod).sort((a, b) => a - b));
      expect(mod.line).toMatch(/^[A-Z0-9].*\.$/);
    },
  );

  it('says more and less, sooner and slower the way its numbers go', () => {
    const says = (id: string): string => content.mods.get(id)!.line;
    expect(says('twin')).toMatch(/more bullets and 10% more heat/);
    expect(says('piercing')).toMatch(/one more enemy.*more heat/);
    expect(says('seeking')).toMatch(/slower/);
    expect(says('cool')).toMatch(/less heat/);
    expect(says('quick')).toMatch(/sooner/);
    expect(says('chained')).toMatch(/longer/);
    expect(says('plated')).toMatch(/pip/);
    const by = (id: string, stat: string) =>
      content.mods.get(id)!.effects.find((effect) => effect.stat === stat)!;
    expect(by('cool', 'heatPerShot').mul).toBeLessThan(1);
    expect(by('piercing', 'heatPerShot').mul).toBeGreaterThan(1);
    expect(by('quick', 'recharge').mul).toBeLessThan(1);
    expect(by('chained', 'dashRecharge').mul).toBeGreaterThan(1);
    expect(by('seeking', 'bulletSpeed').mul).toBeLessThan(1);
  });

  it('is true of the part it makes, number by number', () => {
    const gun = (id: string) => {
      const part = content.parts.get(id)!;
      if (part.slot !== 'arm') throw new Error('not an arm');
      return { part, pattern: content.patterns.get(part.patternId!)! };
    };
    const [plain, twin] = [gun('autocannon'), gun('autocannon+twin')];
    const bullets = (g: typeof plain) => g.part.fireRate * g.pattern.bulletsPerVolley;
    expect(bullets(twin) / bullets(plain)).toBeCloseTo(1.2, 1);
    expect(
      (twin.part.fireRate * twin.part.heatPerShot) / (plain.part.fireRate * plain.part.heatPerShot),
    ).toBeCloseTo(1.1, 1);
    expect(twin.part.weight - plain.part.weight).toBe(1);
    expect(gun('autocannon+piercing').pattern.pierce - plain.pattern.pierce).toBe(1);
    expect(gun('autocannon+piercing').part.heatPerShot / plain.part.heatPerShot).toBeCloseTo(
      1.2,
      5,
    );
    expect(gun('autocannon+seeking').pattern.homing).toBe(90);
    expect(gun('autocannon+seeking').pattern.speed / plain.pattern.speed).toBeCloseTo(0.85, 5);
    expect(gun('autocannon+cool').part.heatPerShot / plain.part.heatPerShot).toBeCloseTo(0.7, 5);
    const pulse = content.parts.get('pulse')!;
    const quick = content.parts.get('pulse+quick')!;
    if (
      pulse.slot !== 'back' ||
      quick.slot !== 'back' ||
      !('cooldownMs' in pulse && 'cooldownMs' in quick)
    ) {
      throw new Error('not a pulse');
    }
    expect(quick.cooldownMs / pulse.cooldownMs).toBeCloseTo(0.8, 5);
    expect([quick.weight - pulse.weight, quick.powerDraw - pulse.powerDraw]).toEqual([1, 1]);
    const [sprint, chained] = ['sprint-legs', 'sprint-legs+chained'].map((id) =>
      content.parts.get(id)!,
    );
    if (sprint?.slot !== 'legs' || chained?.slot !== 'legs') throw new Error('not legs');
    expect(chained.dash.charges - sprint.dash.charges).toBe(1);
    expect(chained.dash.cooldownMs / sprint.dash.cooldownMs).toBeCloseTo(1.2, 5);
    const [cold, plated] = ['cold-core', 'cold-core+plated'].map((id) => content.parts.get(id)!);
    if (cold?.slot !== 'core' || plated?.slot !== 'core') throw new Error('not cores');
    expect([plated.pips - cold.pips, plated.weight - cold.weight]).toEqual([1, 3]);
  });
});

describe('the files that make them', () => {
  const files = (): ModFiles => new ModFiles();

  it('refuse a modifier that changes nothing, or breaks a rule, for a part it was made for', () => {
    const nothing = files();
    nothing.mods.push({
      ...{ id: 'dull', name: 'Dull', line: 'Nothing.', slots: ['core'], skip: [] },
      effects: [{ stat: 'weight', add: 0 }],
    });
    expect(() => parseContent(nothing.all())).toThrow(/dull on .* changes nothing/);
    const shells = files();
    shells.mods[0]!.skip = [];
    expect(() => parseContent(shells.all())).toThrow(/twin on siege-mortar .* breaks the rules/);
    const lacking = files();
    lacking.mods.push({
      ...{ id: 'jet', name: 'Jet', line: 'Jets.', slots: ['core'], skip: [] },
      effects: [{ stat: 'dashCharges', add: 1 }],
    });
    expect(() => parseContent(lacking.all())).toThrow(/nothing for dashCharges to change/);
  });

  it('refuse a skip of no part, a repeated modifier, and a part that already has one', () => {
    const skip = files();
    skip.mods[0]!.skip.push({ part: 'nope', why: 'No such part.' });
    expect(() => parseContent(skip.all())).toThrow(/skips no part "nope"/);
    const twice = files();
    twice.mods.push(structuredClone(twice.mods[0]!));
    expect(() => parseContent(twice.all())).toThrow(/"twin" is used twice/);
    const given = files();
    Object.assign(given.parts[0]!, { mod: 'twin', base: 'x' });
    expect(() => parseContent(given.all())).toThrow(/names a modifier/);
    const plus = files();
    plus.parts[0]!.id = 'a+b';
    expect(() => parseContent(plus.all())).toThrow();
  });

  it('refuse a modifier for civil or Veil-touched parts', () => {
    const civil = files();
    civil.mods[0]!.tiers = ['civil'];
    expect(() => parseContent(civil.all())).toThrow(/mods\.json/);
  });

  it('give every plain part with a modifier its parts, and a content with none of them still loads', () => {
    const none = files();
    none.mods.length = 0;
    const bare: Content = parseContent(none.all());
    expect(bare.parts.size).toBe(content.parts.size - made.length);
    expect(isMade({ id: 'a+b' })).toBe(true);
  });
});
