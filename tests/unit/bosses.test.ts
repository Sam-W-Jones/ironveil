import { describe, expect, it } from 'vitest';
import { spawnBullet } from '../../src/sim/bullets';
import { attacksOf, healthOf, phaseOf, type Enemy } from '../../src/sim/enemies';
import { launchShell } from '../../src/sim/shells';
import type { World } from '../../src/sim/world';
import { distance, kill, openRoom, play, put } from './foes';

/** A boss's phases, and the first three bosses. */

const BOSSES = ['gatekeeper', 'loom', 'paragon', 'drover', 'turnstile', 'twain'] as const;

/** Hits a boss with one shot of yours for this much, from behind, where none has a plate. */
function hit(world: World, boss: Enemy, damage: number): void {
  const { x, y, facing, def } = boss;
  const from = def.radius + 5;
  const at = { x: x - Math.cos(facing) * from, y: y - Math.sin(facing) * from };
  spawnBullet(world.playerBullets, at.x, at.y, facing, 600, 4, {
    range: 400,
    pierce: 0,
    damage,
  });
  play(world, 1);
}

describe.each(BOSSES)('the %s', (id) => {
  it('has three phases, each with attacks of its own, and says which it is in', () => {
    const world = openRoom({ you: { x: 900, y: 450 } });
    const boss = put(world, id, { x: 300, y: 450 });
    expect(boss.def.rank).toBe('boss');
    expect(phaseOf(boss)).toEqual({ phase: 1, of: 3 });
    const first = attacksOf(boss);
    for (const phase of [2, 3]) {
      hit(world, boss, healthOf(boss));
      expect(phaseOf(boss)).toEqual({ phase, of: 3 });
      expect(attacksOf(boss)).not.toEqual(first);
      play(world, 60);
    }
    expect(world.tally.bossPhases).toBe(2);
  });

  it('never skips a phase, however hard one shot hits, and dies after its last', () => {
    const world = openRoom({ you: { x: 900, y: 450 } });
    const boss = put(world, id, { x: 300, y: 450 });
    const health = healthOf(boss);
    hit(world, boss, 10 * health);
    expect(boss.harm).toBeCloseTo(health * (1 - boss.def.phases[0]!.belowHealth), 9);
    play(world, 60);
    hit(world, boss, 10 * health);
    expect(boss.harm).toBeCloseTo(health * (1 - boss.def.phases[1]!.belowHealth), 9);
    play(world, 60);
    hit(world, boss, 10 * health);
    expect(world.enemies).toEqual([]);
    expect(world.tally.kills).toBe(1);
  });

  it('starts a phase by clearing the air, then stands unhurt, and acts as the pause ends', () => {
    const world = openRoom({ you: { x: 900, y: 450 } });
    const boss = put(world, id, { x: 300, y: 450 });
    play(world, 400);
    const { enemyBullets, player, shells, arena, content } = world;
    spawnBullet(enemyBullets, 100, 100, 0, 10, 5);
    const sky = { shells, side: 'enemy' } as const;
    launchShell(sky, content.patterns.get('mortar-shell')!, boss, player, arena);
    hit(world, boss, healthOf(boss));
    expect(enemyBullets.count).toBe(0);
    expect(shells).toEqual([]);
    expect([boss.attack, boss.warning, boss.charge]).toEqual([null, null, null]);
    const { x, y, harm } = boss;
    const { tally } = world;
    const [volleys, charges, warnings] = [tally.enemyVolleys, tally.charges, tally.warnings];
    for (let n = 0; n < 59; n++) hit(world, boss, 5);
    expect([boss.x, boss.y, boss.harm]).toEqual([x, y, harm]);
    expect([tally.enemyVolleys, tally.charges, tally.warnings]).toEqual([
      volleys,
      charges,
      warnings,
    ]);
    play(world, 30);
    expect(tally.warnings).toBeGreaterThan(warnings);
    hit(world, boss, 5);
    expect(boss.harm).toBeGreaterThan(harm);
  });
});

describe('the Gatekeeper', () => {
  it('leaves gaps in its walls of bullets that you fit through', () => {
    const world = openRoom({ you: { x: 900, y: 450 } });
    const boss = put(world, 'gatekeeper', { x: 300, y: 450 });
    boss.def.attacks = boss.def.attacks.filter(
      (attack) => attack.kind === 'fire' && attack.patternId === 'gate-wall',
    );
    boss.next = boss.last = 0;
    let row: number[] = [];
    play(world, 200, () => {
      const b = world.enemyBullets;
      if (row.length > 0 || b.count === 0) return;
      row = Array.from(b.y.subarray(0, b.count)).sort((p, q) => p - q);
    });
    const gaps = row.slice(1).map((y, k) => y - row[k]!);
    expect(gaps.filter((gap) => gap > 100)).toHaveLength(1);
    expect(row.length).toBeGreaterThan(15);
  });
});

describe('the Loom', () => {
  it('calls in Gnats in its second phase, and they fall with it', () => {
    const world = openRoom({ you: { x: 900, y: 450 } });
    const boss = put(world, 'loom', { x: 300, y: 450 });
    hit(world, boss, healthOf(boss));
    play(world, 200);
    const gnats = world.enemies.filter(({ owner }) => owner === boss.id);
    expect(gnats.length).toBeGreaterThan(0);
    boss.phase = 2;
    kill(boss);
    play(world, 1);
    expect(world.enemies).toEqual([]);
  });

  it('fires from the edges in its last, standing still', () => {
    const world = openRoom({ you: { x: 900, y: 450 } });
    const boss = put(world, 'loom', { x: 300, y: 450 });
    boss.phase = 2;
    boss.next = 0;
    const { x, y } = boss;
    let near = 0;
    play(world, 120, () => {
      const b = world.enemyBullets;
      for (let i = 0; i < b.count; i++) {
        if (b.x[i] === b.prevX[i] && distance({ x: b.x[i]!, y: b.y[i]! }, boss) < 60) near += 1;
      }
    });
    expect([boss.x, boss.y]).toEqual([x, y]);
    expect(world.enemyBullets.count).toBeGreaterThan(10);
    expect(near).toBe(0);
  });
});

describe('the Paragon', () => {
  it('dashes, shows its lance before it fires it, and cuts only when you are close', () => {
    for (const [away, close] of [
      [500, false],
      [90, true],
    ] as const) {
      const world = openRoom({ seed: 4, you: { x: 600, y: 450 } });
      const boss = put(world, 'paragon', { x: 600 - away, y: 450 });
      boss.phase = 1;
      let cuts = 0;
      let lances = 0;
      play(world, 1200, () => {
        // It is kept where it is, so that you stay as far from it as this.
        const { attack, windup } = boss;
        if (!boss.charge) Object.assign(boss, { x: 600 - away, y: 450 });
        if (attack?.kind !== 'fire' || windup !== 0) return;
        if (attack.patternId === 'paragon-cut') cuts += 1;
        if (attack.patternId === 'paragon-lance') lances += boss.warning?.kind === 'line' ? 1 : 0;
      });
      expect(cuts > 0).toBe(close);
      expect(lances).toBeGreaterThan(0);
      expect(world.tally.charges > 0).toBe(!close);
    }
  });
});
