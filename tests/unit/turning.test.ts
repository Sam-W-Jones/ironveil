import { describe, expect, it } from 'vitest';
import type { MoveDef } from '../../src/data/schemas';
import { plateOf, type Enemy } from '../../src/sim/enemy';
import { forecast } from '../../src/sim/scanner';
import { addEnemy } from '../../src/sim/spawning';
import { stepsIn } from '../../src/sim/time';
import { backShare, facingAfter } from '../../src/sim/turning';
import { enemyContext, statsOf, type World } from '../../src/sim/world';
import { spawnBullet } from '../../src/sim/bullets';
import { between, fresh, openRoom, play, put } from './foes';

/** Bodies that turn by themselves, and what goes round with them (plan, Phase 10: the Turnstile). */

const RADIANS = Math.PI / 180;

/** The Turnstile, doing nothing but turn, and as `move` says when given. */
function turner(world: World, move?: MoveDef): Enemy {
  const boss = put(world, 'turnstile', { x: 600, y: 450 });
  if (move) boss.def.move = move;
  boss.idle = -1e9;
  return boss;
}

/** Shoots at an enemy from this far round its front, and says whether that hurt it. */
function hurtsFrom(world: World, boss: Enemy, off: number): boolean {
  const before = boss.harm;
  const angle = boss.facing + off;
  const reach = boss.def.radius + 12;
  const at = { x: boss.x + Math.cos(angle) * reach, y: boss.y + Math.sin(angle) * reach };
  spawnBullet(world.playerBullets, at.x, at.y, angle + Math.PI, 600, 4, {
    range: 60,
    pierce: 0,
    damage: 1,
  });
  play(world, 2);
  return boss.harm > before;
}

describe('one that turns by itself', () => {
  it('turns at its own rate wherever you are, and never leaves its place', () => {
    for (const you of [
      { x: 200, y: 450 },
      { x: 600, y: 800 },
    ]) {
      const world = openRoom({ you });
      const boss = turner(world, { kind: 'stand', turn: { degPerSec: 30 } });
      const from = boss.facing;
      // One that walks into it moves off, and it does not.
      const husk = put(world, 'husk', { x: 640, y: 450 }, { idle: -1e9 });
      play(world, 60);
      expect(boss.facing - from).toBeCloseTo(30 * RADIANS, 9);
      expect([boss.x, boss.y]).toEqual([600, 450]);
      expect(Math.hypot(husk.x - 600, husk.y - 450)).toBeGreaterThanOrEqual(
        boss.def.radius + husk.def.radius - 1e-6,
      );
    }
  });

  it('turns back every so often, after a sign that grows from 0 to 1', () => {
    const world = openRoom({ you: { x: 200, y: 450 } });
    const back = { everyMs: 2000, signMs: 500 };
    const boss = turner(world, { kind: 'stand', turn: { degPerSec: 30, back } });
    const turns: number[] = [];
    let way = boss.turn;
    let shown = 0;
    let last = 0;
    play(world, 600, (n) => {
      const share = backShare(boss);
      if (share !== null) {
        expect(share).toBeGreaterThanOrEqual(shown === 0 ? 0 : last);
        expect(share).toBeLessThan(1);
        shown += 1;
        last = share;
      }
      if (boss.turn === way) return;
      way = boss.turn;
      turns.push(n);
      // The whole of the sign has been shown by then.
      expect(shown).toBeGreaterThanOrEqual(stepsIn(back.signMs) - 1);
      expect(last).toBeGreaterThan(0.9);
      shown = 0;
    });
    expect(turns).toEqual([120, 240, 360, 480, 600]);
  });

  it('counts each sign as one warning, as it begins, so that it is heard', () => {
    const world = openRoom({ you: { x: 200, y: 450 } });
    const back = { everyMs: 2000, signMs: 500 };
    const boss = turner(world, { kind: 'stand', turn: { degPerSec: 30, back } });
    const heard: number[] = [];
    let { warnings } = world.tally;
    play(world, 360, (n) => {
      if (world.tally.warnings === warnings) return;
      expect(world.tally.warnings).toBe(warnings + 1);
      expect(backShare(boss)).toBe(0);
      ({ warnings } = world.tally);
      heard.push(n);
    });
    expect(heard).toEqual([90, 210, 330]);
  });

  it('is foreseen by facingAfter, over a turn back and all', () => {
    const world = openRoom({ you: { x: 200, y: 450 } });
    const back = { everyMs: 1500, signMs: 500 };
    const boss = turner(world, { kind: 'stand', turn: { degPerSec: 40, back } });
    play(world, 37);
    const said = [10, 60, 130, 260].map((steps) => facingAfter(boss, steps));
    const was: number[] = [];
    play(world, 260, (n) => {
      if ([10, 60, 130, 260].includes(n)) was.push(boss.facing);
    });
    was.forEach((facing, i) => expect(facing).toBeCloseTo(said[i]!, 9));
  });
});

describe('the Turnstile', () => {
  it('stands in the middle of its room, wherever you come in', () => {
    const world = openRoom({ you: { x: 100, y: 800 } });
    expect(addEnemy(world.spawner, 'turnstile', world.enemies, enemyContext(world))).toBe(true);
    expect(world.enemies[0]).toMatchObject({ x: 600, y: 450 });
  });

  it('has a room of its own with a whole ring to walk round it in', () => {
    const { content } = openRoom();
    const { width, height, cover } = content.rooms.get('ring-hall')!;
    const { radius } = content.enemies.get('turnstile')!;
    const [x, y] = [width / 2, height / 2];
    // No block is nearer than this to it, all the way round.
    for (const block of cover) {
      const dx = Math.max(block.x - x, 0, x - block.x - block.w);
      const dy = Math.max(block.y - y, 0, y - block.y - block.h);
      expect(Math.hypot(dx, dy)).toBeGreaterThan(radius + 100);
    }
    expect(Math.min(width, height) / 2 - radius).toBeGreaterThan(400);
  });

  it('takes no harm from in front, wherever that has gone, and all of it from behind', () => {
    const world = openRoom({ you: { x: 200, y: 450 } });
    const boss = turner(world);
    for (let k = 0; k < 6; k++) {
      expect(hurtsFrom(world, boss, 0)).toBe(false);
      expect(hurtsFrom(world, boss, 75 * RADIANS)).toBe(false);
      expect(hurtsFrom(world, boss, Math.PI)).toBe(true);
      expect(hurtsFrom(world, boss, -110 * RADIANS)).toBe(true);
      play(world, 90);
    }
  });

  it('sheds its plate as its last phase begins, and keeps it till then', () => {
    const world = openRoom({ you: { x: 200, y: 450 } });
    const boss = turner(world);
    const plated: boolean[] = [];
    for (let phase = 0; phase < 3; phase++) {
      boss.phase = phase;
      boss.idle = -1e9;
      plated.push(plateOf(boss) !== undefined);
      expect(hurtsFrom(world, boss, 0)).toBe(phase === 2);
    }
    expect(plated).toEqual([true, true, false]);
  });

  it('fires each stream along the same side of its body all the while it turns', () => {
    for (const [phase, count] of [
      [0, 2],
      [1, 3],
      [2, 4],
    ] as const) {
      const world = openRoom({ you: { x: 200, y: 450 } });
      const boss = put(world, 'turnstile', { x: 600, y: 450 });
      boss.phase = phase;
      boss.idle = 1e6;
      boss.next = 0;
      const offs = new Set<number>();
      let volleys = 0;
      play(world, 300, () => {
        const { vx, vy } = world.enemyBullets;
        const now = fresh(world).filter((i) => Math.hypot(vx[i]!, vy[i]!) > 0);
        if (now.length === 0) return;
        volleys += 1;
        expect(now).toHaveLength(count);
        for (const i of now) {
          const off = between(Math.atan2(vy[i]!, vx[i]!), boss.facing) / RADIANS;
          offs.add(((Math.round(off / 5) * 5) % 360) + 0);
        }
      });
      expect(volleys).toBeGreaterThan(10);
      // -180 and 180 are the same way.
      const sides = new Set([...offs].map((off) => (off === -180 ? 180 : off)));
      expect(sides.size).toBe(count);
    }
  });

  it('shows a line along every stream before the first comes', () => {
    const world = openRoom({ you: { x: 200, y: 450 } });
    const boss = put(world, 'turnstile', { x: 600, y: 450 });
    play(world, 5);
    expect(boss.warning).toMatchObject({ kind: 'line' });
    expect(boss.warning!.more).toHaveLength(1);
    const { angle, more } = boss.warning!;
    // One out of each side, and they go on turning as it winds up.
    expect(Math.abs(between(angle, boss.facing))).toBeCloseTo(Math.PI / 2, 9);
    expect(Math.abs(between(more![0]!.angle, angle))).toBeCloseTo(Math.PI, 9);
    play(world, 20);
    expect(boss.warning!.angle).not.toBeCloseTo(angle, 2);
  });

  it('is seen by a scanner where its streams will be, and not where they are', () => {
    const world = openRoom({ you: { x: 200, y: 450 } });
    const boss = put(world, 'turnstile', { x: 600, y: 450 }, { idle: 0 });
    boss.attack = null;
    const { content, tuning, player } = world;
    let foreseen: { at: number; headings: readonly number[] } | null = null;
    let fired: number[] = [];
    play(world, 400, (step) => {
      if (!foreseen && !boss.attack) {
        const next = forecast(boss, content, tuning.enemies, player, 1500);
        if (next) foreseen = { at: step + next.steps, headings: next.headings };
      }
      const now = fresh(world);
      if (now.length === 0 || fired.length > 0) return;
      const { vx, vy } = world.enemyBullets;
      fired = now.map((i) => Math.atan2(vy[i]!, vx[i]!));
      expect(foreseen).not.toBeNull();
      expect(Math.abs(foreseen!.at - step)).toBeLessThanOrEqual(1);
      foreseen!.headings.forEach((heading, i) => {
        expect(Math.abs(between(heading, fired[i]!))).toBeLessThan(0.02);
      });
    });
    expect(fired).toHaveLength(2);
  });

  it('streams at a speed that a walk at its edge keeps ahead of', () => {
    const world = openRoom();
    const { move, phases } = world.content.enemies.get('turnstile')!;
    const { moveSpeed } = statsOf(world).player;
    for (const each of [move, ...phases.map((phase) => phase.move)]) {
      if (each.kind !== 'stand' || !each.turn) throw new Error('it turns in every phase');
      // At arm's length of its shortest guns, 220 px, it goes no faster than you walk.
      expect(each.turn.degPerSec * RADIANS * 220).toBeLessThan(moveSpeed);
    }
  });
});
