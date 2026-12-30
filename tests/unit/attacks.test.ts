import { describe, expect, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import type { AttackDef, EnemyDef } from '../../src/data/schemas';
import { attacksOf, contactOf } from '../../src/sim/enemies';
import { timesOf, windupSteps } from '../../src/sim/attacks';
import { pipsLeft } from '../../src/sim/armour';
import { statsOf, type World } from '../../src/sim/world';
import { distance, fresh, openRoom, play, put, shooter, warningsOf } from './foes';
import { fitsIn } from './playerRoom';

/** What enemies do to you, and that each warning always comes its full time before. */

describe('every warning in the game', () => {
  const content = loadBuiltInContent();
  const cases = [...content.enemies.values()].flatMap((def) =>
    [def.attacks, ...def.phases.map(({ attacks }) => attacks)].map(
      (_, phase) => [`${def.id}, phase ${phase + 1}`, def, phase] as const,
    ),
  );

  it.each(cases)('comes its full time before the attack: %s', (_, { id }: EnemyDef, phase) => {
    const world = openRoom({ seed: 5 });
    const enemy = put(world, id, { x: 350, y: 380 });
    enemy.phase = phase;
    enemy.next = 0;
    enemy.last = attacksOf(enemy).length - 1;
    /** The windup under way, since when, and what it had fired and charged before. */
    let began: { attack: AttackDef; at: number; steps: number } | null = null;
    const deeds = (): number => {
      const { enemyVolleys, charges, summons } = world.tally;
      return enemyVolleys + charges + summons;
    };
    let before = 0;
    const done = new Set<AttackDef>();
    play(world, 2400, (n) => {
      const { attack, windup, warning } = enemy;
      // Only its own deeds count here, not those of any it calls in.
      for (const other of world.enemies) if (other !== enemy) other.idle = -1e9;
      expect(warning !== null, 'a warning shows for the whole windup').toBe(windup !== null);
      if (began && windup === null) {
        // Gone in the very step the attack comes, its full time after it began.
        expect(n - began.at).toBe(began.steps);
        if (began.attack.kind !== 'summon') expect(deeds()).toBeGreaterThan(before);
        done.add(began.attack);
        began = null;
      }
      if (windup !== null) {
        // What comes back off a wall does so in the step the next charge of a chain winds up.
        const chained = began === null && enemy.chain > 0;
        // Each charge of a chain has a windup of its own.
        began ??= { attack: attack!, at: n, steps: windupSteps(timesOf(enemy)!) };
        expect(began.attack).toBe(attack);
        if (!chained) expect(deeds(), 'it does nothing before its time').toBe(before);
      } else if (deeds() > before && attack) {
        // What it is doing now has been warned of, unless it never warns.
        expect(done.has(attack) || windupSteps(attack) === 0).toBe(true);
      }
      before = deeds();
      // You walk in a square, in and out of its attacks' ranges.
      const lap = Math.floor(n / 90) % 4;
      world.player.x += [2.5, 0, -2.5, 0][lap]!;
      world.player.y += [0, 2.5, 0, -2.5][lap]!;
    });
    for (const attack of attacksOf(enemy)) {
      // A cut needs you close, which this walk may never be.
      if (windupSteps(attack) > 0 && !attack.maxRange) expect(done.has(attack)).toBe(true);
    }
  });
});

describe('a windup', () => {
  it('roots the enemy, and its share runs from 0 to nearly 1', () => {
    const world = openRoom();
    const enemy = shooter(world, [{ windupMs: 500 }]);
    enemy.def.move = { kind: 'chase', range: 0 };
    const shares: number[] = [];
    play(world, 30, () => shares.push(enemy.warning!.share));
    expect(shares[0]).toBe(0);
    expect(shares[29]).toBeCloseTo(29 / 30, 9);
    // It walked in the step it began, before it chose, and then stood still.
    expect(enemy.x).toBeCloseTo(200 + 1.5, 9);
    play(world, 1);
    expect(enemy.warning).toBeNull();
    expect(fresh(world)).toHaveLength(12);
    expect(world.tally.warnings).toBe(1);
  });

  it('follows you until its lock, then holds its aim', () => {
    const world = openRoom({ you: { x: 700, y: 450 } });
    const enemy = shooter(world, [
      { patternId: 'lancer-shot', windupMs: 500, lockMs: 200, warning: 'line' },
    ]);
    const angles: number[] = [];
    play(world, 30, () => {
      angles.push(enemy.warning!.angle);
      world.player.y += 3;
    });
    // The shot is due in step 31, and it last looked 12 steps before, in step 19.
    for (let n = 1; n < 19; n++) expect(angles[n]).toBeGreaterThan(angles[n - 1]!);
    for (let n = 19; n < 30; n++) expect(angles[n]).toBe(angles[18]);
    play(world, 1);
    const [i] = fresh(world);
    const { enemyBullets: b } = world;
    expect(Math.atan2(b.vy[i!], b.vx[i!])).toBeCloseTo(angles[18]!, 5);
  });

  it('with no lock follows you up to the shot', () => {
    const world = openRoom({ you: { x: 700, y: 450 } });
    shooter(world, [{ patternId: 'gnat-shot', windupMs: 300 }]);
    play(world, 18, () => (world.player.y += 4));
    play(world, 1);
    const [i] = fresh(world);
    const { enemyBullets: b, player } = world;
    expect(Math.atan2(b.vy[i!], b.vx[i!])).toBeCloseTo(
      Math.atan2(player.y - 450, player.x - 200),
      5,
    );
  });
});

describe('an enemy chooses its attack', () => {
  it('in order, passing over those out of range or sight', () => {
    const world = openRoom({ cover: [{ x: 380, y: 300, w: 40, h: 300 }] });
    const enemy = shooter(world, [
      { patternId: 'bulwark-fan', needsSight: true },
      { patternId: 'gnat-shot', maxRange: 300 },
      { patternId: 'warden-fan', minRange: 300 },
      { patternId: 'husk-ring' },
    ]);
    const used: string[] = [];
    let last: string | null = null;
    play(world, 260, () => {
      const id = enemy.emitter.pattern?.id ?? null;
      if (fresh(world).length > 0) used.push(`${fresh(world).length}`);
      if (id !== last) last = id;
    });
    // Three bullets from the Warden's fan, twelve from the ring.
    expect(used.slice(0, 4)).toEqual(['3', '12', '3', '12']);
  });

  it('waits when it can do none of them, and acts as soon as it can', () => {
    const world = openRoom();
    shooter(world, [{ maxRange: 200 }]);
    play(world, 200);
    expect(world.tally.enemyVolleys).toBe(0);
    world.player.x = 350;
    play(world, 1);
    expect(world.tally.enemyVolleys).toBe(1);
  });
});

describe('spread', () => {
  it('puts each shot a little off, never by more than it says', () => {
    const world = openRoom();
    const enemy = shooter(world, [{ patternId: 'gnat-shot', cooldownMs: 50, spreadDeg: 10 }]);
    const offs: number[] = [];
    play(world, 200, () => {
      for (const i of fresh(world)) {
        const { vx, vy } = world.enemyBullets;
        offs.push(Math.atan2(vy[i]!, vx[i]!));
      }
    });
    expect(enemy.facing).toBe(0);
    expect(offs.length).toBeGreaterThan(20);
    const most = (10 * Math.PI) / 180;
    for (const off of offs) expect(Math.abs(off)).toBeLessThanOrEqual(most + 1e-6);
    expect(Math.max(...offs)).toBeGreaterThan(most / 3);
    expect(Math.min(...offs)).toBeLessThan(-most / 3);
  });
});

describe("a Lancer's line", () => {
  it('is as long as the shot flies: to the cover in its way, or the wall', () => {
    const cover = [{ x: 700, y: 300, w: 60, h: 300 }];
    const world = openRoom({ cover, you: { x: 600, y: 450 } });
    const lancer = put(world, 'lancer', { x: 200, y: 450 });
    lancer.def.move = { kind: 'stand' };
    const [seen] = warningsOf(world, lancer, 62);
    expect(seen!.last.kind).toBe('line');
    expect(seen!.last.angle).toBeCloseTo(0, 9);
    // The bullet, 5 px in radius, meets the block at x = 700.
    expect(Math.abs(200 + seen!.last.length - 695)).toBeLessThan(5);
    expect(seen!.last.width).toBe(10);
    let farthest = 0;
    play(world, 60, () => {
      const { x, count } = world.enemyBullets;
      for (let i = 0; i < count; i++) farthest = Math.max(farthest, x[i]!);
    });
    expect(farthest).toBeGreaterThan(680);
    expect(farthest).toBeLessThan(700);
  });

  it('only comes once it can see you', () => {
    const world = openRoom({ cover: [{ x: 380, y: 24, w: 40, h: 852 }] });
    const lancer = put(world, 'lancer', { x: 200, y: 450 });
    lancer.def.move = { kind: 'stand' };
    play(world, 300);
    expect(world.tally.warnings).toBe(0);
  });
});

describe('a Ram', () => {
  /** A Ram that has just seen you, and how its first charge went. */
  function charge(world: World, x: number, y: number) {
    const ram = put(world, 'ram', { x, y });
    ram.def.move = { kind: 'stand' };
    const starts = { x, y };
    const [seen] = warningsOf(world, ram, 49);
    let steps = 1;
    let hit = 0;
    play(world, 200, () => {
      if (!ram.charge) return;
      steps += 1;
      hit = Math.max(hit, contactOf(ram));
      expect(fitsIn(world.arena, ram, ram.def.radius)).toBe(true);
    });
    return { ram, lane: seen!.last, went: distance(ram, starts), steps, hit };
  }

  it('charges as far as its lane shows: to the wall', () => {
    const { ram, lane, went, hit } = charge(openRoom(), 850, 450);
    expect(lane.kind).toBe('lane');
    expect(lane.width).toBe(36);
    // 700 px at most, and the wall is farther than that from here.
    expect(lane.length).toBe(700);
    expect(went).toBeCloseTo(700, 6);
    // It does more to you on the move than standing there.
    expect(hit).toBe(2);
    expect(contactOf(ram)).toBe(1);
  });

  it('is stopped short by cover, just where the lane ends', () => {
    // Past you on the way, so its lane is clear as far as you.
    const world = openRoom({ cover: [{ x: 300, y: 300, w: 60, h: 300 }] });
    const { lane, went, ram } = charge(world, 850, 450);
    expect(lane.length).toBeLessThan(480);
    expect(Math.abs(went - lane.length)).toBeLessThan(4);
    expect(ram.x - 18).toBeGreaterThanOrEqual(360 - 1e-6);
  });

  it('never sets off through a gap it does not fit through', () => {
    const cover = [
      { x: 700, y: 24, w: 40, h: 411 },
      { x: 700, y: 465, w: 40, h: 411 },
    ];
    const world = openRoom({ cover });
    const ram = put(world, 'ram', { x: 850, y: 450 });
    ram.def.move = { kind: 'stand' };
    play(world, 200);
    expect(world.tally.charges).toBe(0);
  });

  it('stands stunned at the end, then rests before the next', () => {
    const world = openRoom();
    const ram = put(world, 'ram', { x: 850, y: 450 });
    ram.def.move = { kind: 'stand' };
    play(world, 48);
    let stood = 0;
    let warned = 0;
    let last = ram.x;
    play(world, 400, (n) => {
      if (!ram.charge && ram.stun > 0 && ram.x === last) stood += 1;
      if (ram.warning && warned === 0) warned = n;
      last = ram.x;
    });
    // 1200 ms stunned, as 72 steps, less the one it stops in.
    expect(stood).toBeGreaterThanOrEqual(70);
    expect(world.tally.charges).toBeGreaterThanOrEqual(1);
  });

  it('costs more pips when it runs into you than when it only touches you', () => {
    const lost = (charging: boolean): number => {
      const world = openRoom();
      world.invulnerable = false;
      const ram = put(world, 'ram', { x: charging ? 850 : 615, y: 450 });
      ram.def.move = { kind: 'stand' };
      if (!charging) ram.idle = -1e9;
      const full = pipsLeft(world.player.armour, statsOf(world).armour);
      play(world, charging ? 90 : 1);
      return full - pipsLeft(world.player.armour, statsOf(world).armour);
    };
    expect(lost(false)).toBe(1);
    expect(lost(true)).toBe(2);
  });
});
