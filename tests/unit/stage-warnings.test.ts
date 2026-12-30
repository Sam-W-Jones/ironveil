import { describe, expect, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import type { SlotName } from '../../src/sim/build';
import { createEnemy, type Enemy } from '../../src/sim/enemies';
import { NO_INPUT } from '../../src/sim/player';
import { step, type World } from '../../src/sim/world';
import { noteMarks, show } from './stages';
import { makeWorld } from './worlds';

/** The warnings, shields and shells on the stage: that each is as big as what it stands for. */

/** An empty room with one enemy this far to the right of the mech, past its warm-up. */
function facing(id: string, distance = 200, trait?: string): { world: World; enemy: Enemy } {
  const world = makeWorld(1, 0);
  world.arena = { ...world.arena, cover: [] };
  world.invulnerable = true;
  const { player, content } = world;
  Object.assign(player, { x: 500, y: 400, prevX: 500, prevY: 400 });
  const at = { x: 500 + distance, y: 400 };
  const enemy = createEnemy(900, content.enemies.get(id)!, at, Math.PI, world.rng, {
    trait: trait === undefined ? null : content.elites.get(trait)!,
  });
  enemy.age = 10_000;
  world.enemies.push(enemy);
  return { world, enemy };
}

/** Plays until the enemy warns, and a little on. */
function untilWarned(world: World, enemy: Enemy, stage: ReturnType<typeof show>): void {
  for (let i = 0; i < 900 && !enemy.warning; i++) stage.play(1);
  stage.play(5);
  expect(enemy.warning).not.toBeNull();
}

describe('what an enemy is about to do', () => {
  it('shows a charge as a lane as wide as the enemy that comes down it, from its edge to its end', () => {
    const { world, enemy } = facing('ram', 260);
    const stage = show(world);
    untilWarned(world, enemy, stage);
    const laid = noteMarks(stage.marks);
    stage.draw();
    const { angle, length, width } = enemy.warning!;
    expect(width).toBeGreaterThanOrEqual(enemy.def.radius * 2);
    const lane = laid.find(({ kind, spread }) => kind === 'band' && spread === width)!;
    expect(lane.angle).toBe(angle);
    expect(lane.reach).toBe(length);
    expect(Math.hypot(lane.x - enemy.x, lane.y - enemy.y)).toBeCloseTo(enemy.def.radius, 6);
  });

  it('keeps a charge’s flames at the body, however far it moves between two frames', () => {
    const { world, enemy } = facing('ram', 260);
    const stage = show(world);
    for (let i = 0; i < 900 && !enemy.charge; i++) stage.play(1);
    // A slow screen: many steps pass before the next frame.
    for (let i = 0; i < 10 && enemy.charge; i++) step(world, NO_INPUT);
    expect(enemy.charge).not.toBeNull();
    const from: number[] = [];
    const { jet } = stage.marks;
    stage.marks.jet = (point, ...rest) => {
      from.push(Math.abs(point.x - enemy.x));
      jet.call(stage.marks, point, ...rest);
    };
    stage.draw();
    expect(from.length).toBeGreaterThan(0);
    for (const gap of from) expect(gap).toBeLessThan(enemy.def.radius * 3);
  });

  it('shows the line of a Lancer’s shot, which narrows as the shot nears', () => {
    const { world, enemy } = facing('lancer', 260);
    const stage = show(world);
    untilWarned(world, enemy, stage);
    const laid = noteMarks(stage.marks);
    const widest = (): number => {
      laid.length = 0;
      stage.draw();
      return Math.max(...laid.filter(({ kind }) => kind === 'band').map(({ spread }) => spread));
    };
    const early = widest();
    stage.play(15);
    expect(widest()).toBeLessThan(early);
  });

  it('shows where a shell will land, at its true size, until it does', () => {
    const { world, enemy } = facing('mortar', 260);
    const stage = show(world);
    for (let i = 0; i < 900 && world.shells.length === 0; i++) stage.play(1);
    const shell = world.shells[0]!;
    const laid = noteMarks(stage.marks);
    stage.draw();
    const { x1, y1, radius } = shell;
    expect(laid).toContainEqual(expect.objectContaining({ x: x1, y: y1, reach: radius }));
    expect(stage.shells.root.children.filter(({ visible }) => visible)).toHaveLength(
      world.shells.length,
    );
    // Dead, it fires no more, and what is in the air comes down.
    enemy.harm = 1e6;
    stage.play(shell.steps + 2);
    expect(stage.shells.root.children.filter(({ visible }) => visible)).toHaveLength(0);
  });

  it('flashes a gun for a volley, and never for a charge or a summons', () => {
    // A Paragon charges from the first, and a Loom sends for others in its second phase.
    for (const [id, phase] of [
      ['paragon', 0],
      ['loom', 1],
    ] as const) {
      const { world, enemy } = facing(id, 300);
      enemy.phase = phase;
      const stage = show(world);
      let [fired, count] = [0, 0];
      let firing = false;
      Object.defineProperty(enemy.emitter, 'fired', {
        get: () => count,
        set: (to: number) => {
          firing ||= to > count;
          count = to;
        },
      });
      for (let i = 0; i < 2400; i++) {
        stage.play(1);
        if (firing) fired += 1;
        firing = false;
      }
      expect(world.tally.charges + world.tally.summons, id).toBeGreaterThan(1);
      expect(stage.enemies.report()[0]!.volleys, id).toBe(fired);
    }
  });

  it('rings an elite, and no other', () => {
    const rings = (trait?: string): number => {
      const { world } = facing('husk', 260, trait);
      const stage = show(world);
      let floor = 0;
      const { onFloor } = stage.marks;
      stage.marks.onFloor = (...mark) => {
        if (mark[3].hole === 0.82) floor += 1;
        onFloor.apply(stage.marks, mark);
      };
      stage.play(1);
      return floor;
    };
    expect(rings()).toBe(0);
    expect(rings('plated')).toBe(1);
  });

  it('lights what a Warden shields, and shows how far its shield reaches', () => {
    const { world, enemy: warden } = facing('warden', 200);
    const husk = createEnemy(
      901,
      world.content.enemies.get('husk')!,
      { x: warden.x + 40, y: warden.y + 40 },
      0,
      world.rng,
    );
    husk.age = 10_000;
    world.enemies.push(husk);
    const stage = show(world);
    stage.play(2);
    expect(husk.damageShare).toBeLessThan(1);
    const laid = noteMarks(stage.marks);
    stage.draw();
    const reach = warden.def.aura!.radius;
    expect(laid).toContainEqual(expect.objectContaining({ kind: 'circle', x: warden.x, reach }));
    expect(laid.some(({ kind, x }) => kind === 'circle' && x === husk.x)).toBe(true);
  });
});

describe('your own parts at work', () => {
  const content = loadBuiltInContent();

  it('draws a blade’s arc as wide and as far as it cuts', () => {
    const { world } = facing('husk', 400);
    world.player.build.rightArm = 'arc-blade';
    const stage = show(world);
    stage.play(1);
    const laid = noteMarks(stage.marks);
    stage.play(2, { fire: true, aimAt: { x: 900, y: 400 } });
    const { sweep } = content.parts.get('arc-blade') as {
      sweep: { radius: number; arcDeg: number };
    };
    const arc = laid.find(({ kind }) => kind === 'arc')!;
    expect(arc.reach).toBe(sweep.radius);
    expect(arc.spread).toBeCloseTo((sweep.arcDeg * Math.PI) / 360, 9);
  });

  it('draws a shield only while it is up', () => {
    const { world } = facing('husk', 400);
    world.player.build.rightArm = 'bulwark-shield';
    world.player.build.leftArm = null;
    const stage = show(world);
    const laid = noteMarks(stage.marks);
    const arcs = (fire: boolean): number => {
      laid.length = 0;
      stage.play(1, { fire, aimAt: { x: 900, y: 400 } });
      return laid.filter(({ kind }) => kind === 'arc').length;
    };
    expect(arcs(false)).toBe(0);
    expect(arcs(true)).toBeGreaterThan(0);
    expect(arcs(false)).toBe(0);
  });

  it('ends a blade’s light with its cut when the tuning leaves it no time to fade', () => {
    const { world } = facing('husk', 400);
    world.player.build.rightArm = 'arc-blade';
    world.tuning.gear.sweepFadeMs = 0;
    const stage = show(world);
    const shares: (number | undefined)[] = [];
    const { arc } = stage.marks;
    stage.marks.arc = (...laid) => {
      shares.push(laid[6]);
      arc.apply(stage.marks, laid);
    };
    stage.play(4, { fire: true, aimAt: { x: 900, y: 400 } });
    expect(shares.length).toBeGreaterThan(0);
    for (const share of shares) expect(share).toSatisfy(Number.isFinite);
  });

  it('burns a flame behind a missile, and none behind a plain shot', () => {
    const jets = (arm: string): number => {
      const { world } = facing('husk', 300);
      Object.assign(world.player.build, { leftArm: null, rightArm: arm, back: null });
      const stage = show(world);
      let laid = 0;
      const { jet } = stage.marks;
      const fire = { fire: true, aimAt: { x: 900, y: 400 } };
      for (let i = 0; i < 90 && world.playerBullets.count === 0; i++) stage.play(1, fire);
      stage.play(4);
      const shots = world.playerBullets.count;
      stage.marks.jet = (...all) => {
        laid += 1;
        jet.apply(stage.marks, all);
      };
      stage.draw();
      expect(shots, arm).toBeGreaterThan(0);
      return laid;
    };
    expect(jets('autocannon')).toBe(0);
    expect(jets('missile-pod')).toBeGreaterThan(0);
  });

  it('draws every part in every slot it fits, fired and with Q pressed', () => {
    for (const part of content.parts.values()) {
      const { world } = facing('husk', 260);
      const { slot } = part;
      const slots: SlotName[] = slot === 'arm' ? ['leftArm', 'rightArm'] : [slot];
      for (const name of slots) Object.assign(world.player.build, { [name]: part.id });
      world.player.weapon.heat.value = 40;
      const stage = show(world);
      stage.play(3);
      stage.play(1, { fire: true, ability: true, dash: true, moveX: 1 });
      stage.play(60, { fire: true, moveX: 1, aimAt: { x: 900, y: 400 } });
      expect(stage.mech.report().visible, part.id).toBe(true);
    }
  });
});
