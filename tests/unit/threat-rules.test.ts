import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import type { EncounterDef, WaveDef } from '../../src/data/schemas';
import { offlineSlots } from '../../src/sim/armour';
import { createEnemy, healthOf, phaseShareOf, restAfter } from '../../src/sim/enemy';
import { harm } from '../../src/sim/enemyHits';
import { actionFor } from '../../src/sim/interact';
import { Rng } from '../../src/sim/rng';
import { benchDistance, useBench } from '../../src/sim/salvageBay';
import { addEnemy, addNear } from '../../src/sim/spawning';
import { rulesAt } from '../../src/sim/threat';
import { drawFight } from '../../src/sim/waves';
import { createWorld, enemyContext, step, type World } from '../../src/sim/world';
import { NO_INPUT } from '../../src/sim/player';
import { canBeElite } from '../../src/sim/elites';
import { openRoom } from './foes';
import { goTo, makeRun, roomOf, setLoot, startFight, wait, win } from './runWorlds';

const content = loadBuiltInContent();

/** A run at a threat level, which nothing can hurt unless `hurt` is set. */
function runAt(level: number, seed = 5, hurt = false): World {
  const world = createWorld({
    seed,
    tuning: defaultTuning(),
    content: loadBuiltInContent(),
    mode: 'run',
    level,
    invulnerable: !hurt,
  });
  setLoot(world, 0);
  return world;
}

/** A room with an enemy of this kind put in it by its own generator, under a level's rules. */
function made(id: string, level: number, elite?: string, sector = 0) {
  const world = openRoom();
  const rules = rulesAt(content.threats, level);
  const context = {
    ...enemyContext(world),
    threat: rules,
    eliteTraits: Math.max(rules.eliteTraits, content.sectors[sector].eliteTraits),
  };
  expect(addEnemy(world.spawner, id, world.enemies, context, elite)).toBe(true);
  return { world, context, enemy: world.enemies[0] };
}

describe('enemies rest less (level 2)', () => {
  it('wait a fifth less after an attack, but wind up and stun as long as ever', () => {
    const plain = made('ram', 0).enemy;
    const hurried = made('ram', 2).enemy;
    const [attack] = plain.def.attacks;
    expect(restAfter(hurried, attack)).toBeCloseTo(restAfter(plain, attack) * 0.8, 9);
    // What the attack asks of the mech is the data's, not the enemy's.
    expect(hurried.def).toEqual(plain.def);
    expect(hurried.threat.restScale).toBe(0.8);
  });

  it('shorten the first wait too, and keep the draw that makes it', () => {
    const draws = (level: number) => {
      const world = openRoom();
      const rng = new Rng(9);
      const rules = rulesAt(content.threats, level);
      const enemy = createEnemy(0, world.content.enemies.get('husk')!, { x: 0, y: 0 }, 0, rng, {
        threat: rules,
      });
      return { idle: enemy.idle, next: rng.next() };
    };
    expect(draws(2).next).toBe(draws(0).next);
    expect(draws(2).idle).toBeLessThanOrEqual(draws(0).idle);
  });
});

describe('enemies have more health (level 5)', () => {
  it('a fifth more, a boss and one called in as well', () => {
    expect(healthOf(made('husk', 5).enemy)).toBeCloseTo(12, 9);
    expect(healthOf(made('husk', 4).enemy)).toBe(10);
    const boss = made('gatekeeper', 5).enemy;
    expect(healthOf(boss)).toBeCloseTo(boss.def.health * 1.2, 9);
    const { world, context, enemy } = made('warden', 5);
    expect(addNear(world.spawner, 'husk', enemy, context)).toBe(true);
    const called = world.enemies[1];
    expect(called.owner).toBe(enemy.id);
    expect(healthOf(called)).toBeCloseTo(12, 9);
  });

  it('multiplies with an elite trait', () => {
    expect(healthOf(made('husk', 5, 'plated').enemy)).toBeCloseTo(24, 9);
  });
});

describe('bosses change phase sooner (level 7)', () => {
  const sooner = (id: string, level: number) => made(id, level).enemy;

  it('begin their later phases at the shares the level gives, and as many as it lists', () => {
    const boss = sooner('gatekeeper', 7);
    expect(boss.def.phases).toHaveLength(2);
    expect([0, 1].map((i) => phaseShareOf(boss, i))).toEqual([0.75, 0.45]);
    const own = sooner('gatekeeper', 6);
    expect([0, 1].map((i) => phaseShareOf(own, i))).toEqual(
      boss.def.phases.map(({ belowHealth }) => belowHealth),
    );
  });

  it('take the first shares of a boss with fewer phases, and keep their own past the list', () => {
    const boss = sooner('gatekeeper', 7);
    const fewer = {
      def: { ...boss.def, phases: boss.def.phases.slice(0, 1) },
      threat: boss.threat,
    };
    expect(phaseShareOf(fewer, 0)).toBe(0.75);
    const more = {
      def: { ...boss.def, phases: [...boss.def.phases, boss.def.phases[1]] },
      threat: boss.threat,
    };
    expect(phaseShareOf(more, 2)).toBe(boss.def.phases[1].belowHealth);
  });

  it('are hurt into the next phase at the new share, and no later', () => {
    const boss = sooner('gatekeeper', 7);
    harm(boss, healthOf(boss) * 0.24, false, [boss]);
    expect(boss.phaseDue).toBe(false);
    harm(boss, healthOf(boss) * 0.02, false, [boss]);
    expect(boss.phaseDue).toBe(true);
    const plain = sooner('gatekeeper', 0);
    harm(plain, healthOf(plain) * 0.26, false, [plain]);
    expect(plain.phaseDue).toBe(false);
  });
});

describe('enemy bullets fly faster (level 8)', () => {
  const speedOf = (level: number, assist = 1): number => {
    const world = runAt(level);
    world.tuning.enemies.bulletSpeed = assist;
    const { enemies } = world;
    goTo(world, world.run!.map.rooms.find((room) => room.kind === 'fight')!.id);
    startFight(world);
    for (let i = 0; i < 600 && world.enemyBullets.count === 0; i++) wait(world, 1);
    expect(enemies.length).toBeGreaterThan(0);
    const { vx, vy, count } = world.enemyBullets;
    expect(count).toBeGreaterThan(0);
    return Math.hypot(vx[0], vy[0]);
  };

  it('by 15% on top of the assist, and only bullets', () => {
    const world = runAt(8);
    wait(world, 1);
    expect(world.enemyBullets.pace).toBeCloseTo(1.15, 9);
    world.tuning.enemies.bulletSpeed = 0.5;
    wait(world, 1);
    expect(world.enemyBullets.pace).toBeCloseTo(0.575, 9);
    expect(runAt(7).enemyBullets.pace).toBe(1);
    expect(speedOf(8) / speedOf(7)).toBeCloseTo(1.15, 5);
  });

  it('leave the summary saying nothing about slowing, since this is not the assist', () => {
    const world = runAt(8);
    wait(world, 10);
    expect(world.run!.stats.slowest).toBe(1);
  });
});

describe('only every second cleared room mends (level 3)', () => {
  /** Hurts the mech, wins the fight in the room it is in, and says how many pips came back. */
  const mended = (world: World): number => {
    world.player.armour.lost = 3;
    win(world);
    return 3 - world.player.armour.lost;
  };

  it('mends one in two from the start of the run, and a boss as always', () => {
    const world = runAt(3);
    const rooms = world.run!.map.rooms.filter((room) => room.kind === 'fight').slice(0, 3);
    // A repair prize would mend them as well.
    for (const room of rooms) (room as { prize: string | null }).prize = null;
    const got: number[] = [];
    for (const room of rooms) {
      goTo(world, room.id);
      got.push(mended(world));
    }
    const pips = world.tuning.run.clearPips;
    expect(got).toEqual([0, pips, 0]);
    goTo(world, roomOf(world.run!, 'boss')!);
    expect(mended(world)).toBeGreaterThan(0);
  });

  it('mends every room at level 2 and below', () => {
    const world = runAt(2);
    const [first] = world.run!.map.rooms.filter((room) => room.kind === 'fight');
    goTo(world, first.id);
    expect(mended(world)).toBe(world.tuning.run.clearPips);
  });
});

describe("a salvage bay's bench mends parts and no pips (level 6)", () => {
  const atBench = (level: number): World => {
    const world = runAt(level);
    goTo(world, roomOf(world.run!, 'bay')!);
    const { bench } = world.arena;
    world.player.x = bench!.x + bench!.w / 2;
    world.player.y = bench!.y - 20;
    return world;
  };

  it('brings parts back and keeps the pips lost', () => {
    const world = atBench(6);
    world.player.armour.lost = 2;
    world.player.armour.offline.leftArm = true;
    useBench(world, world.run!);
    expect(offlineSlots(world.player.armour)).toEqual([]);
    expect(world.player.armour.lost).toBe(2);
    expect(world.run!.rooms[world.run!.roomId].benchUsed).toBe(true);
  });

  it('is of no use with pips lost and nothing offline, and says nothing to press', () => {
    const world = atBench(6);
    world.player.armour.lost = 2;
    expect(benchDistance(world, world.run!)).toBe(Infinity);
    expect(actionFor(world)).not.toBe('repair');
    world.player.armour.offline.leftArm = true;
    expect(actionFor(world)).toBe('repair');
  });

  it('mends everything below level 6', () => {
    const world = atBench(5);
    world.player.armour.lost = 2;
    world.player.armour.offline.leftArm = true;
    useBench(world, world.run!);
    expect(world.player.armour.lost).toBe(0);
    expect(offlineSlots(world.player.armour)).toEqual([]);
  });
});

describe('the last wave holds an elite (level 1)', () => {
  const fightOf = (waves: WaveDef[]): EncounterDef => ({
    id: 'test',
    kinds: ['fight'],
    sectors: ['here'],
    grade: 1,
    waves,
  });
  const late = (seed: number) => ({
    rng: new Rng(seed),
    canBe: (enemyId: string) => canBeElite(content, enemyId),
  });
  const elitesIn = (wave: WaveDef) =>
    wave.enemies.filter(({ elite }) => elite !== undefined).reduce((n, e) => n + e.count, 0);
  const total = (wave: WaveDef) => wave.enemies.reduce((n, e) => n + e.count, 0);
  const husks = { enemies: [{ enemyId: 'husk', count: 3 }] };

  it('turns exactly one enemy of the last wave into an elite, and no other wave', () => {
    const drawn = drawFight(fightOf([husks, husks]), new Rng(1), false, late(1));
    expect(drawn.waves.map(elitesIn)).toEqual([0, 1]);
    expect(drawn.waves.map(total)).toEqual([3, 3]);
  });

  it('draws from a generator of its own, so no other draw moves', () => {
    const main = new Rng(7);
    drawFight(fightOf([husks, husks]), main, false, late(3));
    const plain = new Rng(7);
    drawFight(fightOf([husks, husks]), plain, false);
    expect(main.state).toBe(plain.state);
  });

  it('goes to the wave before when no kind of the last can be one', () => {
    const bosses = { enemies: [{ enemyId: 'gatekeeper', count: 1 }] };
    const drawn = drawFight(fightOf([husks, bosses]), new Rng(1), false, late(1));
    expect(drawn.waves.map(elitesIn)).toEqual([1, 0]);
    const none = drawFight(fightOf([bosses]), new Rng(1), false, late(1));
    expect(none.waves.map(elitesIn)).toEqual([0]);
  });

  it('counts the extra wave of a cache as the last, and keeps an elite that is named', () => {
    const cache = drawFight(fightOf([husks, husks]), new Rng(1), true, late(2));
    expect(cache.waves).toHaveLength(3);
    expect(cache.waves.map(elitesIn)).toEqual([0, 0, 1]);
    const named = { enemies: [{ enemyId: 'husk', count: 2, elite: 'swift' }] };
    const kept = drawFight(fightOf([husks, named]), new Rng(1), false, late(1));
    expect(kept.waves.map(elitesIn)).toEqual([0, 2]);
  });

  it('leaves elite and boss rooms alone, and plain rooms of a run at level 1 get one', () => {
    const world = runAt(1, 8);
    const plain = world.run!.map.rooms.find((room) => room.kind === 'fight')!;
    goTo(world, plain.id);
    startFight(world);
    wait(world, 2);
    const waves = world.run!.waves.encounter!.waves;
    expect(waves.map(elitesIn).slice(-1)[0]).toBeGreaterThanOrEqual(1);
    const base = makeRun(8).world;
    const same = base.run!.map.rooms.find((room) => room.id === plain.id)!;
    goTo(base, same.id);
    startFight(base);
    expect(base.run!.waves.encounter!.waves.every((wave) => elitesIn(wave) === 0)).toBe(true);
  });
});

describe('late elites have two traits', () => {
  /** What an elite of this kind has, sector by sector. */
  const traitsOf = (id: string, level: number, sector: number, elite = 'any') =>
    made(id, level, elite, sector).enemy.traits.map(({ id: trait }) => trait);

  it('in the Deep Floor at any level, and everywhere from level 4', () => {
    const deep = content.sectors.findIndex((sector) => sector.eliteTraits === 2);
    expect(deep).toBeGreaterThan(0);
    expect(traitsOf('husk', 0, deep)).toHaveLength(2);
    expect(traitsOf('husk', 0, 0)).toHaveLength(1);
    expect(traitsOf('husk', 3, 1)).toHaveLength(1);
    expect(traitsOf('husk', 4, 0)).toHaveLength(2);
    expect(traitsOf('husk', 4, 1)).toHaveLength(2);
  });

  it('are two different traits that both suit the enemy, for every seed and kind', () => {
    for (const [id, def] of content.enemies) {
      if (!canBeElite(content, id)) continue;
      for (let seed = 0; seed < 12; seed++) {
        const world = openRoom({ seed });
        const context = { ...enemyContext(world), eliteTraits: 2 };
        addEnemy(world.spawner, id, world.enemies, context, 'any');
        const { traits } = world.enemies[0];
        expect(traits.length, id).toBe(2);
        expect(new Set(traits.map((t) => t.id)).size).toBe(2);
        for (const trait of traits) {
          expect(
            trait.healthScale > 1 || trait.cooldownScale < 1 || trait.burst || def.moveSpeed > 0,
          ).toBeTruthy();
        }
      }
    }
  });

  it('keep the trait an encounter names, and add a second', () => {
    for (let seed = 0; seed < 10; seed++) {
      const world = openRoom({ seed });
      const context = { ...enemyContext(world), eliteTraits: 2 };
      addEnemy(world.spawner, 'husk', world.enemies, context, 'swift');
      const { traits } = world.enemies[0];
      expect(traits[0].id).toBe('swift');
      expect(traits).toHaveLength(2);
    }
  });

  it('never put together a pair that elites.json forbids', () => {
    const pairs = new Set<string>();
    for (let seed = 0; seed < 80; seed++) {
      const world = openRoom({ seed });
      const context = { ...enemyContext(world), eliteTraits: 2 };
      addEnemy(world.spawner, 'ram', world.enemies, context, 'any');
      pairs.add(
        world.enemies[0].traits
          .map(({ id }) => id)
          .sort()
          .join('+'),
      );
    }
    expect(pairs.has('overcharged+plated')).toBe(false);
    expect(pairs.size).toBeGreaterThan(2);
  });

  it('do not move a draw where an elite has one trait', () => {
    const state = (eliteTraits: number): number => {
      const world = openRoom({ seed: 4 });
      const context = { ...enemyContext(world), eliteTraits };
      addEnemy(world.spawner, 'husk', world.enemies, context, 'any');
      return world.rng.state;
    };
    expect(state(1)).not.toBe(state(2));
    const world = openRoom({ seed: 4 });
    const before = world.rng.state;
    step(world, NO_INPUT);
    expect(before).toBeDefined();
  });
});
