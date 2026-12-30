import { describe, expect, it } from 'vitest';
import type { ChargeDef } from '../../src/data/schemas';
import { windupSteps } from '../../src/sim/attacks';
import type { Enemy } from '../../src/sim/enemies';
import { stepsIn } from '../../src/sim/time';
import { statsOf, type World } from '../../src/sim/world';
import { between, openRoom, play, put, warningsOf } from './foes';

/** Charges in a chain, and what comes of them where they end (plan, Phase 10: the Drover). */

/** A Husk that does nothing but charge, as far as a wall, with this besides. */
function charger(world: World, more: Partial<ChargeDef>, at = { x: 600, y: 200 }): Enemy {
  const enemy = put(world, 'husk', at);
  const charge: ChargeDef = {
    kind: 'charge',
    speed: 600,
    distance: 3000,
    contactDamage: 1,
    stunMs: 500,
    swerveDeg: 0,
    cooldownMs: 5000,
    windupMs: 500,
    lockMs: 200,
    minRange: 0,
    needsSight: false,
    ...more,
  };
  Object.assign(enemy.def, { move: { kind: 'stand' }, attacks: [charge], health: 100 });
  enemy.last = 0;
  return enemy;
}

describe('a chain of charges', () => {
  const again = [
    { windupMs: 300, lockMs: 100 },
    { windupMs: 200, lockMs: 100 },
  ];

  it('warns for each a time of its own, aims each anew, and stands only after the last', () => {
    const world = openRoom({ you: { x: 600, y: 700 } });
    const foe = charger(world, { again });
    const stood: number[] = [];
    let n = 0;
    const seen = warningsOf(world, foe, 500, () => {
      n += 1;
      if (foe.stun > 0) stood.push(n);
      // You go round the room, so that each has to turn.
      world.player.x = 600 + 250 * Math.cos(n / 60);
    });
    expect(seen.map(({ from, to }) => to - from)).toEqual([30, 18, 12]);
    expect(seen.every(({ last }) => last.kind === 'lane')).toBe(true);
    expect(world.tally.charges).toBe(3);
    expect(world.tally.warnings).toBe(3);
    const [first, second, third] = seen.map(({ last }) => last.angle);
    expect(Math.abs(between(first!, second!))).toBeGreaterThan(0.5);
    expect(Math.abs(between(second!, third!))).toBeGreaterThan(0.5);
    // The half second it stands comes once, at the end.
    expect(stood).toHaveLength(30);
    expect(stood[0]).toBeGreaterThan(seen[2]!.to);
    expect([foe.attack, foe.chain]).toEqual([null, 0]);
  });

  it('is over, chain and all, when a new phase begins', () => {
    const world = openRoom({ seed: 2, you: { x: 1000, y: 450 } });
    const boss = put(world, 'drover', { x: 300, y: 450 });
    boss.idle = 1e6;
    play(world, 200, () => {
      if (boss.chain === 1) boss.phaseDue = true;
    });
    expect(boss.phase).toBe(1);
    expect(boss.chain).toBe(0);
  });

  it('gets shorter with each charge of the Drover’s, and never too short to step aside', () => {
    const world = openRoom();
    const { attacks, phases, radius } = world.content.enemies.get('drover')!;
    const { dash, player } = statsOf(world);
    const step = player.moveSpeed / 60;
    for (const list of [attacks, ...phases.map((phase) => phase.attacks)]) {
      const charge = list.find((attack) => attack.kind === 'charge') as ChargeDef;
      const times = [charge, ...charge.again!];
      expect(times).toHaveLength(3);
      for (let i = 1; i < 3; i++) expect(times[i]!.windupMs).toBeLessThan(times[i - 1]!.windupMs);
      for (const { windupMs, lockMs } of times) {
        expect(windupMs).toBeGreaterThanOrEqual(500);
        // From when the lane holds still, a dash takes you out of its middle with time to spare...
        expect(dash.distance).toBeGreaterThan(radius + 10);
        expect(stepsIn(lockMs)).toBeGreaterThan(stepsIn(dash.durationMs));
        // ...and so does a walk, if you began it with the warning.
        expect(windupSteps({ windupMs }) * step).toBeGreaterThan(radius + 10);
      }
    }
  });
});

describe('the end of a charge', () => {
  it('sends a pattern back the way it came from a wall, and says so with its lane', () => {
    const world = openRoom({ you: { x: 600, y: 700 } });
    const foe = charger(world, { burst: 'drover-spray' });
    const [seen] = warningsOf(world, foe, 31);
    expect(seen!.last.bursts).toBe(true);
    play(world, 200, () => {
      if (foe.charge) expect(world.enemyBullets.count).toBe(0);
    });
    const { bulletsPerVolley } = world.content.patterns.get('drover-spray')!;
    expect(world.tally.enemyVolleys).toBe(1);
    expect(world.enemyBullets.count).toBeGreaterThan(bulletsPerVolley / 2);
    // It hit the wall below, so everything goes up or level.
    const { vy, count } = world.enemyBullets;
    const up = Array.from(vy.slice(0, count)).filter((v) => v < 0.2);
    expect(up.length / count).toBeGreaterThan(0.7);
  });

  it('sends nothing back when nothing stopped it', () => {
    const world = openRoom({ you: { x: 600, y: 700 } });
    const foe = charger(world, { burst: 'drover-spray', distance: 200 });
    const [seen] = warningsOf(world, foe, 31);
    expect(seen!.last.bursts).toBe(false);
    play(world, 100);
    expect(world.tally.enemyVolleys).toBe(0);
    expect(foe.y).toBeCloseTo(400, 6);
  });

  it('hurts it on cover, and ends the chain there, but not on a wall', () => {
    const again = [{ windupMs: 300, lockMs: 100 }];
    const crash = { damage: 15, stunMs: 2000 };
    const pier = [{ x: 540, y: 400, w: 120, h: 60 }];
    for (const [cover, harm, charges, stand] of [
      [pier, 15, 1, 120],
      [[], 0, 2, 30],
    ] as const) {
      const world = openRoom({ cover: [...cover], you: { x: 600, y: 700 } });
      const foe = charger(world, { again, crash });
      let stood = 0;
      play(world, 400, () => {
        if (foe.stun > 0) stood += 1;
      });
      expect([foe.harm, world.tally.charges, stood]).toEqual([harm, charges, stand]);
    }
  });

  it('is never the death of a phase that skips one: harm of its own counts like yours', () => {
    const world = openRoom({ cover: [{ x: 540, y: 400, w: 120, h: 60 }], you: { x: 600, y: 700 } });
    const boss = put(world, 'drover', { x: 600, y: 200 }, { idle: 0 });
    const { health, phases } = boss.def;
    const share = phases[0]!.belowHealth;
    boss.harm = health * (1 - share) - 1;
    const first = boss.def.attacks[0] as ChargeDef;
    first.needsSight = false;
    boss.idle = 1e6;
    play(world, 120);
    expect(boss.harm).toBeCloseTo(health * (1 - share), 6);
    expect(boss.phase).toBe(1);
  });

  it('breaks the crates in its way and is not stopped by them', () => {
    const world = openRoom({ you: { x: 600, y: 800 } });
    world.room.crates = [{ x: 570, y: 400, w: 60, h: 60 }];
    // The crates come with the room.
    const crash = { damage: 15, stunMs: 2000 };
    const foe = charger(world, { crash });
    play(world, 200);
    expect(foe.harm).toBe(0);
    expect(foe.y).toBeGreaterThan(800);
  });
});

describe('the trail of a charge', () => {
  it('is of still bullets, evenly apart, wide enough to walk between, and hangs as long as it says', () => {
    const world = openRoom({ you: { x: 600, y: 700 } });
    const everyPx = 72;
    const foe = charger(world, { trail: { patternId: 'drover-trail', everyPx } });
    const born: number[] = [];
    let last = 0;
    play(world, 31 + 100, (n) => {
      if (world.enemyBullets.count > last) born.push(n);
      last = Math.max(last, world.enemyBullets.count);
    });
    const { x, y, vx, vy, count, radius } = world.enemyBullets;
    expect(count).toBe(Math.floor((876 - foe.def.radius - 200) / everyPx));
    const ys = Array.from(y.slice(0, count)).sort((a, b) => a - b);
    for (let i = 0; i < count; i++) {
      expect(x[i]).toBeCloseTo(600, 6);
      expect([vx[i], vy[i]]).toEqual([0, 0]);
      if (i > 0) expect(ys[i]! - ys[i - 1]!).toBeCloseTo(everyPx, 6);
    }
    // Room for the hitbox and to spare between two of them.
    expect(everyPx - 2 * radius[0]!).toBeGreaterThan(4 * world.tuning.player.hitboxRadius);
    // No volley: nothing flashes, and no gun sounds.
    expect(world.tally.enemyVolleys).toBe(0);
    const life = stepsIn(world.content.patterns.get('drover-trail')!.lifeMs!);
    play(world, life - 100 + 10);
    expect(world.enemyBullets.count).toBeLessThan(count);
    play(world, 100);
    expect(world.enemyBullets.count).toBe(0);
    expect(born[0]).toBeGreaterThan(31);
  });

  it('is shown in the lane before it is there', () => {
    const world = openRoom({ you: { x: 600, y: 700 } });
    const foe = charger(world, { trail: { patternId: 'drover-trail', everyPx: 72 } });
    const [seen] = warningsOf(world, foe, 31);
    const { trail, length } = seen!.last;
    expect(trail).toEqual({ everyPx: 72, length });
    play(world, 100);
    const { y, count } = world.enemyBullets;
    const shown = Array.from({ length: Math.floor(length / 72) }, (_, i) => 200 + 72 * (i + 1));
    expect(Array.from(y.slice(0, count)).sort((a, b) => a - b)).toEqual(
      shown.map((at) => expect.closeTo(at, 6) as number),
    );
  });
});
