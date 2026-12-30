import { describe, expect, it } from 'vitest';
import type { TraitDef } from '../../src/data/schemas';
import { spawnBullet } from '../../src/sim/bullets';
import {
  healthOf,
  hurtNear,
  isShielded,
  restAfter,
  strideOf,
  type Enemy,
} from '../../src/sim/enemies';
import { suits } from '../../src/sim/elites';
import { addEnemy } from '../../src/sim/spawning';
import { enemyContext, type World } from '../../src/sim/world';
import { distance, kill, openRoom, play, put } from './foes';

/** Plates, Wardens' shields, and the traits that make an elite. */

const NEVER = -1e9;

/** Fires one of your bullets at an enemy from `angle` round it, 0 being from the east. */
function shoot(world: World, enemy: Enemy, angle: number, traits = {}): void {
  const from = 60;
  const x = enemy.x + Math.cos(angle) * from;
  const y = enemy.y + Math.sin(angle) * from;
  spawnBullet(world.playerBullets, x, y, angle + Math.PI, 600, 4, {
    range: 400,
    pierce: 0,
    damage: 1,
    ...traits,
  });
}

describe("a Bulwark's plate", () => {
  /** A Bulwark that faces east, at you, and stands there. */
  function bulwark(): { world: World; foe: Enemy } {
    const world = openRoom({ you: { x: 1000, y: 450 } });
    const foe = put(world, 'bulwark', { x: 400, y: 450 }, { idle: NEVER });
    foe.def.move = { kind: 'stand' };
    return { world, foe };
  }

  it('stops your bullets across its arc, and lets in those from the side and behind', () => {
    for (const [degrees, stopped] of [
      [0, true],
      [65, true],
      [-65, true],
      [76, false],
      [-76, false],
      [180, false],
    ] as const) {
      const { world, foe } = bulwark();
      shoot(world, foe, (degrees * Math.PI) / 180);
      play(world, 10);
      expect(foe.harm, `from ${degrees}°`).toBe(stopped ? 0 : 1);
      expect(world.tally.plateHits).toBe(stopped ? 1 : 0);
      expect(world.tally.enemyHits).toBe(stopped ? 0 : 1);
      expect(foe.sincePlateHit === null).toBe(!stopped);
      expect(world.playerBullets.count).toBe(0);
    }
  });

  it('stops one that pierces enemies, but not one that pierces shields', () => {
    const { world, foe } = bulwark();
    shoot(world, foe, 0, { pierce: 3 });
    play(world, 10);
    expect([foe.harm, world.playerBullets.count]).toEqual([0, 0]);
    shoot(world, foe, 0, { piercesShields: true });
    play(world, 10);
    expect(foe.harm).toBe(1);
  });

  it('does not stop a shell, which comes from above', () => {
    const { foe } = bulwark();
    expect(hurtNear([foe], foe.x + 20, foe.y, 40, 3)).toBe(1);
    expect(foe.harm).toBe(3);
  });

  it('turns to face you no faster than its data says', () => {
    const { world, foe } = bulwark();
    Object.assign(world.player, { x: 400, y: 800 });
    const perStep = (foe.def.plate!.turnDegPerSec! * Math.PI) / 180 / 60;
    play(world, 1);
    expect(foe.facing).toBeCloseTo(perStep, 9);
    play(world, 59);
    expect(foe.facing).toBeCloseTo(60 * perStep, 9);
    play(world, 200);
    expect(foe.facing).toBeCloseTo(Math.PI / 2, 9);
  });
});

describe("a Warden's shield", () => {
  it('covers the enemies near it, never itself or another Warden', () => {
    const world = openRoom({ you: { x: 1000, y: 450 } });
    const near = put(world, 'husk', { x: 300, y: 450 }, { idle: NEVER });
    const far = put(world, 'husk', { x: 300, y: 800 }, { idle: NEVER });
    const wardens = [
      put(world, 'warden', { x: 250, y: 400 }, { idle: NEVER }),
      put(world, 'warden', { x: 250, y: 500 }, { idle: NEVER }),
    ];
    for (const { def } of [near, ...wardens]) def.move = { kind: 'stand' };
    play(world, 1);
    expect(isShielded(near)).toBe(true);
    expect(isShielded(far)).toBe(false);
    expect(wardens.map(isShielded)).toEqual([false, false]);
    const { damageScale } = wardens[0]!.def.aura!;
    expect(near.damageShare).toBe(damageScale);
    shoot(world, near, 0);
    play(world, 10);
    expect(near.harm).toBeCloseTo(damageScale, 9);
    shoot(world, near, 0, { piercesShields: true });
    play(world, 10);
    expect(near.harm).toBeCloseTo(1 + damageScale, 9);
  });

  it('goes when the Warden does, and starts only once it is active', () => {
    const world = openRoom({ you: { x: 1000, y: 450 } });
    const husk = put(world, 'husk', { x: 300, y: 450 }, { idle: NEVER });
    husk.age = 100;
    world.tuning.enemies.warmupMs = 500;
    const warden = put(world, 'warden', { x: 260, y: 450 }, { idle: NEVER });
    play(world, 29);
    expect(isShielded(husk)).toBe(false);
    play(world, 2);
    expect(isShielded(husk)).toBe(true);
    kill(warden);
    play(world, 2);
    expect(isShielded(husk)).toBe(false);
  });
});

describe('an elite', () => {
  it('plated has twice the health, and is slower', () => {
    const world = openRoom();
    const plain = put(world, 'husk', { x: 100, y: 100 });
    const elite = put(world, 'husk', { x: 300, y: 100 }, { trait: 'plated' });
    expect(elite.traits[0]?.id).toBe('plated');
    expect(healthOf(elite)).toBe(2 * healthOf(plain));
    expect(strideOf(elite)).toBeLessThan(strideOf(plain));
    elite.harm = healthOf(plain) + 1;
    play(world, 1);
    expect(world.enemies).toContain(elite);
  });

  it('swift walks faster, and overcharged rests less but warns as long', () => {
    const world = openRoom();
    const plain = put(world, 'lancer', { x: 100, y: 100 });
    const swift = put(world, 'lancer', { x: 100, y: 100 }, { trait: 'swift' });
    const quick = put(world, 'lancer', { x: 300, y: 100 }, { trait: 'overcharged' });
    const [attack] = plain.def.attacks;
    expect(strideOf(swift)).toBeGreaterThan(1.3 * strideOf(plain));
    expect(restAfter(quick, attack!)).toBeLessThan(0.7 * restAfter(plain, attack!));
    world.enemies.length = 0;
    world.enemies.push(quick);
    quick.def.move = { kind: 'stand' };
    let warned = 0;
    play(world, 61, () => (warned += quick.warning ? 1 : 0));
    expect(warned).toBe(60);
  });

  it('volatile fires a ring where it dies', () => {
    const world = openRoom({ you: { x: 1000, y: 800 } });
    const elite = put(world, 'husk', { x: 300, y: 300 }, { trait: 'volatile', idle: NEVER });
    elite.def.move = { kind: 'stand' };
    play(world, 5);
    expect(world.enemyBullets.count).toBe(0);
    kill(elite);
    play(world, 1);
    const { count, x, y } = world.enemyBullets;
    expect(count).toBe(world.content.patterns.get('volatile-ring')!.bulletsPerVolley);
    for (let i = 0; i < count; i++) {
      expect(distance({ x: x[i]!, y: y[i]! }, { x: 300, y: 300 })).toBeLessThan(5);
    }
  });

  it("of 'any' kind gets one of the traits that suit it, picked by the seed", () => {
    const rolls = (id: string): Set<string> => {
      const seen = new Set<string>();
      for (let seed = 1; seed <= 40; seed++) {
        const world = openRoom({ seed });
        expect(addEnemy(world.spawner, id, world.enemies, enemyContext(world), 'any')).toBe(true);
        seen.add(world.enemies[0]!.traits[0]!.id);
      }
      return seen;
    };
    expect(rolls('husk')).toEqual(new Set(['plated', 'overcharged', 'swift', 'volatile']));
    // A Sentry never walks, so being swift would change nothing.
    expect(rolls('sentry')).toEqual(new Set(['plated', 'overcharged', 'volatile']));
  });

  it('comes the same way from the same seed', () => {
    const trait = (): string => {
      const world = openRoom({ seed: 9 });
      addEnemy(world.spawner, 'husk', world.enemies, enemyContext(world), 'any');
      return world.enemies[0]!.traits[0]!.id;
    };
    expect(trait()).toBe(trait());
  });

  it('suits a trait only when that changes something about it', () => {
    const { content } = openRoom();
    const swift = content.elites.get('swift') as TraitDef;
    expect(suits(swift, content.enemies.get('sentry')!)).toBe(false);
    expect(suits(swift, content.enemies.get('ram')!)).toBe(true);
  });
});
