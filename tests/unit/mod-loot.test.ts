import { describe, expect, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import { createEnemy } from '../../src/sim/enemies';
import { leaveFrom, modChance, pickFrom, pickPart, rollMod } from '../../src/sim/loot';
import { payElite, payPrize } from '../../src/sim/prizes';
import { Rng } from '../../src/sim/rng';
import { dropBossParts } from '../../src/sim/run';
import { currentRoom } from '../../src/sim/runState';
import { statsOf, type World } from '../../src/sim/world';
import { goTo, makeRun, roomOf } from './runWorlds';

/** How parts with modifiers come from loot (Phase 10). */

const content = loadBuiltInContent();
const lying = (world: World): string[] => world.floor.items.map(({ partId }) => partId);
const at = { x: 500, y: 300 };

/** Whether a part has a variant, so that a modifier could be rolled for it. */
const hasMods = (id: string): boolean => (content.variants.get(id)?.length ?? 0) > 0;

/** A run where every part that can have a modifier does, or none does. */
function run(seed: number, chance: number) {
  const made = makeRun(seed);
  made.world.tuning.loot.modMilitary = chance;
  made.world.tuning.loot.modPrototype = chance;
  return made;
}

describe('the modifier of a part from loot', () => {
  it('is a quarter of the time for military parts, half for prototype, and never for the rest', () => {
    const { world } = makeRun(1);
    const count = (id: string, n = 4000): number => {
      let modified = 0;
      for (let key = 0; key < n; key++) if (rollMod(world, 7, key, id) !== id) modified += 1;
      return modified / n;
    };
    expect(count('autocannon')).toBeGreaterThan(0.22);
    expect(count('autocannon')).toBeLessThan(0.28);
    expect(count('charge-lance')).toBeGreaterThan(0.46);
    expect(count('charge-lance')).toBeLessThan(0.54);
    for (const id of ['scattergun', 'biped-legs', 'echo-carbine', 'null-core']) {
      expect(count(id, 500), id).toBe(0);
    }
    expect([modChance(world.tuning, 'civil'), modChance(world.tuning, 'veil')]).toEqual([0, 0]);
  });

  it('is one of the modifiers that suit the part, and is its own part of the same kind', () => {
    const { world } = makeRun(1);
    const seen = new Set<string>();
    world.tuning.loot.modMilitary = 1;
    for (let key = 0; key < 200; key++) {
      const id = rollMod(world, 3, key, 'autocannon');
      seen.add(id);
      expect(content.parts.get(id)).toMatchObject({ slot: 'arm', base: 'autocannon' });
    }
    expect([...seen].sort()).toEqual(
      ['autocannon+cool', 'autocannon+piercing', 'autocannon+seeking', 'autocannon+twin'].sort(),
    );
  });

  it('leaves every other draw as it was, whatever the chance', () => {
    const plain: string[][] = [];
    const states: number[][] = [];
    for (const chance of [0, 0.5, 1]) {
      const { world, run: r } = run(11, chance);
      const picked: string[] = [];
      for (let i = 0; i < 60; i++) {
        const id = pickFrom(world, r, 'enemy', null);
        picked.push(id === null ? '' : (content.parts.get(id)?.base ?? id));
      }
      plain.push(picked);
      states.push([r.loot.state]);
    }
    expect(plain[1]).toEqual(plain[0]);
    expect(plain[2]).toEqual(plain[0]);
    expect(states[1]).toEqual(states[0]);
    expect(states[2]).toEqual(states[0]);
  });

  it('is the same for the same run, whatever the floor holds', () => {
    const [a, b] = [run(5, 0.5), run(5, 0.5)];
    b.world.floor.nextId = 4000;
    for (let i = 0; i < 30; i++) {
      expect(pickFrom(b.world, b.run, 'clear', null)).toBe(pickFrom(a.world, a.run, 'clear', null));
    }
  });
});

describe('every way a part is paid', () => {
  /** Whether every part laid down that could have a modifier has one, or none does. */
  function expectMods(parts: readonly string[], all: boolean): void {
    for (const id of parts) {
      const base = content.parts.get(id)?.base ?? id;
      if (all) expect(content.parts.get(id)?.base !== undefined, id).toBe(hasMods(base));
      else expect(content.parts.get(id)?.base, id).toBeUndefined();
    }
  }

  it.each([['enemy'], ['clear'], ['elite'], ['boss'], ['bay']] as const)(
    'from a %s, by the odds',
    (source) => {
      for (const chance of [0, 1]) {
        for (let seed = 1; seed <= 12; seed++) {
          const { world, run: r } = run(seed, chance);
          for (let i = 0; i < 8; i++)
            leaveFrom(world, r, source, null, { x: 100 + i * 60, y: 200 });
          expectMods(lying(world), chance === 1);
        }
      }
    },
  );

  it('from a prize, a pair from an elite room, a boss and a bay', () => {
    let modified = 0;
    for (const chance of [0, 1]) {
      for (let seed = 1; seed <= 30; seed++) {
        const { world, run: r } = run(seed, chance);
        const stats = statsOf(world);
        payElite(world, r, at);
        const pair = lying(world);
        expect(pair).toHaveLength(2);
        expectMods(pair, chance === 1);
        modified += pair.filter((id) => content.parts.get(id)?.base !== undefined).length;
        world.floor.items.length = 0;
        const boss = createEnemy(900, content.enemies.get('gatekeeper')!, at, 0, new Rng(1));
        dropBossParts(world, r, boss, stats);
        expectMods(lying(world), chance === 1);
        world.floor.items.length = 0;
        for (const prize of ['arms', 'frame', 'systems', 'cache'] as const) {
          (currentRoom(r) as { prize: string }).prize = prize;
          payPrize(world, r, stats, at);
        }
        expectMods(lying(world), chance === 1);
        world.floor.items.length = 0;
        goTo(world, roomOf(r, 'bay')!);
        expectMods(lying(world), chance === 1);
      }
    }
    expect(modified).toBeGreaterThan(10);
  });

  it('but not for the parts a build starts with', () => {
    for (const build of content.builds.values()) {
      for (const id of Object.values(build.slots)) {
        if (id !== null) expect(content.parts.get(id)?.base, `${build.id} ${id}`).toBeUndefined();
      }
    }
  });
});

describe('what loot favours', () => {
  const odds = { tiers: { civil: 0, military: 1, prototype: 0, veil: 0 } };
  const share = (around: string[], id: string, n = 20_000): number => {
    const rng = new Rng(4);
    let found = 0;
    const military = [...content.parts.values()].filter(
      (p) => p.tier === 'military' && !p.base,
    ).length;
    for (let i = 0; i < n; i++) {
      const pick = pickPart(content, odds, rng, {
        luck: null,
        around: new Set(around),
        repeatShare: 0.5,
      });
      if (pick === id) found += 1;
    }
    return found / n / (1 / military);
  };

  it('counts a modified copy of a part you have as half a repeat', () => {
    // 1 is as often as one you have not, and a half is the repeat.
    expect(share([], 'autocannon')).toBeGreaterThan(0.85);
    expect(share(['autocannon'], 'autocannon')).toBeLessThan(0.62);
    expect(share(['autocannon+twin'], 'autocannon')).toBeGreaterThan(0.68);
    expect(share(['autocannon+twin'], 'autocannon')).toBeLessThan(0.82);
  });

  it('never offers two of one plain part from an elite room', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const { world, run: r } = run(seed, 0.5);
      payElite(world, r, at);
      const bases = lying(world).map((id) => content.parts.get(id)?.base ?? id);
      expect(new Set(bases).size, `${seed} ${bases.join()}`).toBe(bases.length);
    }
  });

  it('never lays down as a prize the modified part you wear, and may lay down its other copies', () => {
    let others = 0;
    for (let seed = 1; seed <= 120; seed++) {
      const { world, run: r } = run(seed, 1);
      // Only one gun is left to be found, so the prize can only be one of its copies.
      for (const [id, part] of world.content.parts) {
        if (part.slot === 'arm' && part.base === undefined && id !== 'autocannon') {
          (world.content.parts as Map<string, unknown>).delete(id);
        }
      }
      world.player.build.leftArm = 'autocannon+twin';
      (currentRoom(r) as { prize: string }).prize = 'arms';
      payPrize(world, r, statsOf(world), at);
      for (const id of lying(world)) {
        expect(id).not.toBe('autocannon+twin');
        if (id.startsWith('autocannon+')) others += 1;
      }
    }
    expect(others).toBeGreaterThan(0);
  });

  it('may offer the plain part you wear with a modifier it has not got, but never the one you wear', () => {
    let copies = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const { world, run: r } = run(seed, 1);
      world.player.build.leftArm = 'rotary-cannon';
      payElite(world, r, at);
      for (const id of lying(world)) {
        expect(id).not.toBe('rotary-cannon');
        if (content.parts.get(id)?.base === 'rotary-cannon') copies += 1;
      }
    }
    expect(copies).toBeGreaterThan(0);
  });
});
