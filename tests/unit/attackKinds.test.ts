import { describe, expect, it } from 'vitest';
import { pipsLeft } from '../../src/sim/armour';
import type { AttackDef } from '../../src/data/schemas';
import type { Enemy } from '../../src/sim/enemies';
import { statsOf, type World } from '../../src/sim/world';
import { between, distance, fresh, openRoom, play, put, shooter } from './foes';

/** Stamps, summons, bullets from the edges, mirrored patterns and mines. */

describe("a boss's stamp", () => {
  it('hurts you inside the circle it showed, once, and sends out its ring', () => {
    for (const [away, pips] of [
      [140, 1],
      [175, 0],
    ] as const) {
      const world = openRoom({ you: { x: 300 + away, y: 450 } });
      world.invulnerable = false;
      const boss = shooter(
        world,
        [
          {
            patternId: 'gate-ring',
            windupMs: 600,
            cooldownMs: 1e6,
            stamp: { radius: 150, damage: 1 },
          } as Partial<AttackDef>,
        ],
        300,
      );
      const full = pipsLeft(world.player.armour, statsOf(world).armour);
      play(world, 36, () => {
        expect(boss.warning).toMatchObject({ kind: 'stamp', length: 150, width: 300 });
        expect(pipsLeft(world.player.armour, statsOf(world).armour)).toBe(full);
      });
      play(world, 1);
      expect(fresh(world)).toHaveLength(26);
      world.enemyBullets.count = 0;
      play(world, 10);
      expect(full - pipsLeft(world.player.armour, statsOf(world).armour), `${away}`).toBe(pips);
      expect(world.shells).toEqual([]);
      expect(world.tally.shellLandings).toBe(1);
    }
  });
});

describe('a summon', () => {
  const call = { kind: 'summon', enemyId: 'gnat', count: 2, max: 3 } as Partial<AttackDef>;
  /** An enemy that does nothing but call in Gnats. */
  function caller(world: World): Enemy {
    const enemy = shooter(world, [{}]);
    const { cooldownMs, windupMs, lockMs, minRange, needsSight } = enemy.def.attacks[0]!;
    const base = { cooldownMs, windupMs, lockMs, minRange, needsSight };
    Object.assign(enemy.def, { attacks: [{ ...base, ...call, cooldownMs: 500 }] });
    return enemy;
  }

  it('calls in its count beside it, and never has more than its most', () => {
    const world = openRoom();
    const enemy = caller(world);
    const gnats = (): Enemy[] => world.enemies.filter(({ owner }) => owner === enemy.id);
    play(world, 1);
    expect(gnats()).toHaveLength(2);
    for (const gnat of gnats()) {
      expect(gnat.def.id).toBe('gnat');
      expect(distance(gnat, enemy)).toBeLessThan(80);
    }
    play(world, 120);
    expect(gnats()).toHaveLength(3);
    expect(world.tally.summons).toBe(3);
  });

  it('takes them with it when it dies, and they are no kills of yours', () => {
    const world = openRoom();
    const enemy = caller(world);
    play(world, 1);
    enemy.harm = 1e9;
    play(world, 1);
    expect(world.enemies).toEqual([]);
    expect(world.dead).toHaveLength(3);
    expect(world.tally.kills).toBe(1);
    expect(Object.values(world.tally.killsOf)).toEqual([1]);
  });

  it('leaves no parts, or a caller could be farmed for them', () => {
    const world = openRoom();
    world.tuning.salvage.dropChance = 1;
    const enemy = caller(world);
    play(world, 1);
    for (const gnat of world.enemies) if (gnat.owner === enemy.id) gnat.harm = 1e9;
    play(world, 1);
    expect(world.floor.items).toEqual([]);
    enemy.harm = 1e9;
    play(world, 1);
    expect(world.floor.items).toHaveLength(1);
  });
});

describe('bullets from the edges', () => {
  it('start by a wall, go inward, and never come from one beside you', () => {
    const world = openRoom({ you: { x: 100, y: 450 } });
    shooter(world, [{ patternId: 'loom-threads', origin: 'edges', cooldownMs: 100 }], 800);
    const edges = new Set<number>();
    play(world, 900, () => {
      const { x, y, vx, vy } = world.enemyBullets;
      for (const i of fresh(world)) {
        const gaps = [y[i]! - 24, 1176 - x[i]!, 876 - y[i]!, x[i]! - 24];
        const edge = gaps.indexOf(Math.min(...gaps));
        expect(gaps[edge]).toBeLessThan(8);
        edges.add(edge);
        const inward = [vy[i]!, -vx[i]!, -vy[i]!, vx[i]!][edge]!;
        expect(inward).toBeGreaterThan(0);
      }
    });
    // Not the west one, which is 76 px from you.
    expect([...edges].sort()).toEqual([0, 1, 2]);
  });

  it('come as a curtain across the whole room with one gap you fit through', () => {
    const world = openRoom({ seed: 3 });
    shooter(world, [{ patternId: 'loom-curtain', origin: 'edges', cooldownMs: 100 }], 800);
    let curtains = 0;
    play(world, 600, () => {
      const row = fresh(world);
      if (row.length === 0) return;
      curtains += 1;
      const { x, y, vx, vy } = world.enemyBullets;
      const flat = Math.abs(vy[row[0]!]!) > Math.abs(vx[row[0]!]!);
      const along = row.map((i) => (flat ? x[i]! : y[i]!)).sort((a, b) => a - b);
      const ends = flat ? [24, 1176] : [24, 876];
      const gaps = [...along, ends[1]!].map((at, k) => at - (along[k - 1] ?? ends[0]!));
      const wide = gaps.filter((gap) => gap > 60);
      expect(wide).toHaveLength(1);
      expect(wide[0]).toBeGreaterThan(120);
    });
    expect(curtains).toBeGreaterThan(3);
  });
});

describe('a mirrored pattern', () => {
  it('turns every other volley the other way', () => {
    const world = openRoom();
    shooter(world, [{ patternId: 'gate-shears', cooldownMs: 1e6 }]);
    const middles: number[] = [];
    play(world, 130, () => {
      const shots = fresh(world);
      const { vx, vy } = world.enemyBullets;
      if (shots.length > 0) middles.push(Math.atan2(vy[shots[1]!]!, vx[shots[1]!]!));
    });
    expect(middles).toHaveLength(20);
    // 55° a second, 100 ms a volley.
    const turn = (5.5 * Math.PI) / 180;
    middles.forEach((middle, k) => {
      expect(between(middle, (k % 2 === 1 ? -1 : 1) * turn * k)).toBeCloseTo(0, 5);
    });
  });
});

describe('a Minelayer', () => {
  it('leaves mines where it was, which wait, and go in the end', () => {
    const world = openRoom();
    const layer = put(world, 'minelayer', { x: 300, y: 300 });
    play(world, 1);
    const b = world.enemyBullets;
    expect(b.count).toBe(1);
    const [x, y] = [b.x[0]!, b.y[0]!];
    // In single precision, as bullets are kept.
    expect(distance({ x, y }, { x: layer.x, y: layer.y })).toBeLessThan(1e-3);
    layer.idle = -1e9;
    play(world, 400);
    expect([b.count, b.x[0], b.y[0]]).toEqual([1, x, y]);
    play(world, 30);
    expect(b.count).toBe(0);
  });
});
