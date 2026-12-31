import { describe, expect, it } from 'vitest';
import { setMaker, spawnBullet } from '../../src/sim/bullets';
import { isDown } from '../../src/sim/armour';
import { dropBossParts } from '../../src/sim/bossFall';
import { circleTouchesRect, isCircleInRect } from '../../src/sim/collision';
import { NO_INPUT } from '../../src/sim/player';
import { addEnemy } from '../../src/sim/spawning';
import { launchShell } from '../../src/sim/shells';
import { stepsIn } from '../../src/sim/time';
import { enemyContext, statsOf, step, type World } from '../../src/sim/world';
import { bossOf } from '../../src/sim/runState';
import { takeSnapshot } from '../../src/sim/snapshot';
import { kill, openRoom, play, put } from './foes';
import { goTo, makeRun, press, roomOf, startFight, wait } from './runWorlds';

/** A boss that arrives in view, and falls (plan, Phase 7). */

const BOSSES = ['gatekeeper', 'loom', 'paragon', 'drover', 'twain', 'turnstile'] as const;
/** All but the one that stands in the middle of its room, wherever you are. */
const MOVING = BOSSES.filter((id) => id !== 'turnstile');

/** The view's edges, as the camera holds them inside the room. */
function viewOf(world: World): { left: number; right: number; top: number; bottom: number } {
  const { player, arena } = world;
  const left = Math.min(arena.width - 960, Math.max(0, player.x - 480));
  const top = Math.min(arena.height - 540, Math.max(0, player.y - 270));
  return { left, right: left + 960, top, bottom: top + 540 };
}

describe('a boss arriving', () => {
  it.each(MOVING)('is set down whole in view, in the band, off cover: the %s', (id) => {
    const spots = [
      { x: 600, y: 450 },
      { x: 60, y: 60 },
      { x: 1140, y: 840 },
      { x: 100, y: 800 },
    ];
    for (const you of spots) {
      for (let seed = 1; seed <= 12; seed++) {
        const world = openRoom({ seed, you, cover: [{ x: 500, y: 300, w: 200, h: 100 }] });
        const { near, far } = {
          near: world.tuning.enemies.bossNear,
          far: world.tuning.enemies.bossFar,
        };
        expect(addEnemy(world.spawner, id, world.enemies, enemyContext(world))).toBe(true);
        const boss = world.enemies[0]!;
        const { radius } = boss.def;
        const view = viewOf(world);
        expect(boss.x - radius).toBeGreaterThanOrEqual(view.left);
        expect(boss.x + radius).toBeLessThanOrEqual(view.right);
        expect(boss.y - radius).toBeGreaterThanOrEqual(view.top);
        expect(boss.y + radius).toBeLessThanOrEqual(view.bottom);
        const away = Math.hypot(boss.x - world.player.x, boss.y - world.player.y);
        expect(away).toBeGreaterThanOrEqual(near - 1e-6);
        expect(away).toBeLessThanOrEqual(far + 1e-6);
        const block = world.arena.cover[0]!;
        const nearestX = Math.max(block.x, Math.min(boss.x, block.x + block.w));
        const nearestY = Math.max(block.y, Math.min(boss.y, block.y + block.h));
        expect(Math.hypot(boss.x - nearestX, boss.y - nearestY)).toBeGreaterThanOrEqual(radius);
      }
    }
  });

  it('takes the nearest thing when no place is in the band, and any floor at all when none fits', () => {
    const world = openRoom({ you: { x: 600, y: 450 } });
    // A band no place in the room is in: it still comes, as near as it can.
    world.tuning.enemies.bossNear = 2000;
    world.tuning.enemies.bossFar = 2100;
    expect(addEnemy(world.spawner, 'gatekeeper', world.enemies, enemyContext(world))).toBe(true);
    expect(world.enemies).toHaveLength(1);
  });

  it('is the same from one run of the seed to the next', () => {
    const at = (): number[] => {
      const world = openRoom({ seed: 7, you: { x: 300, y: 300 } });
      addEnemy(world.spawner, 'loom', world.enemies, enemyContext(world));
      return [world.enemies[0]!.x, world.enemies[0]!.y];
    };
    expect(at()).toEqual(at());
  });

  it.each(BOSSES)('neither moves, fires, hurts nor is hurt while it warms up: the %s', (id) => {
    const world = openRoom({ seed: 3, you: { x: 600, y: 450 } });
    world.invulnerable = false;
    const { enemies: rules } = world.tuning;
    rules.bossWarmupMs = 1800;
    const wake = stepsIn(rules.bossWarmupMs);
    const boss = put(world, id, { x: 600, y: 450 }, { idle: 1e6 });
    boss.idle = 0;
    const from = { x: boss.x, y: boss.y };
    const pips = world.player.armour.lost;
    for (let n = 1; n < wake; n++) {
      // Your shots pass through it, and it stands on you and does no harm.
      spawnBullet(world.playerBullets, boss.x - 20, boss.y, 0, 600, 4, {
        range: 60,
        pierce: 0,
        damage: 50,
      });
      step(world, NO_INPUT);
    }
    expect([boss.x, boss.y, boss.harm]).toEqual([from.x, from.y, 0]);
    expect(world.enemyBullets.count).toBe(0);
    expect(world.tally.enemyVolleys).toBe(0);
    expect(world.player.armour.lost).toBe(pips);
  });

  it('does not begin its first attack in the very step it wakes, for bossGraceMs', () => {
    const world = openRoom({ seed: 5, you: { x: 400, y: 450 } });
    const { enemies: rules } = world.tuning;
    rules.bossWarmupMs = 600;
    rules.bossGraceMs = 500;
    expect(addEnemy(world.spawner, 'gatekeeper', world.enemies, enemyContext(world))).toBe(true);
    const boss = world.enemies[0]!;
    const wake = stepsIn(rules.bossWarmupMs);
    let began = -1;
    for (let n = 1; n <= 600 && began < 0; n++) {
      step(world, NO_INPUT);
      if (boss.attack) began = n;
    }
    expect(began).toBeGreaterThan(wake + Math.ceil(stepsIn(rules.bossGraceMs)) - 1);
  });
});

/** A run in its boss room with the boss awake, and you able to be hurt. */
function atBoss(seed = 1, fallMs?: number) {
  const { world, run } = makeRun(seed, false);
  if (fallMs !== undefined) world.tuning.run.bossFallMs = fallMs;
  world.tuning.enemies.bossWarmupMs = 0;
  goTo(world, roomOf(run, 'boss')!);
  startFight(world);
  press(world);
  return { world, run, boss: bossOf(world)! };
}

describe('a boss falling', () => {
  it('clears the air, leaves the fight unwon, and ends with its parts, the doors and the lift', () => {
    const { world, run, boss } = atBoss();
    const { x, y } = boss;
    const total = stepsIn(world.tuning.run.bossFallMs);
    setMaker(world.enemyBullets, boss.def.id);
    spawnBullet(world.enemyBullets, 100, 100, 0, 10, 5);
    launchShell(
      { shells: world.shells, side: 'enemy' },
      world.content.patterns.get('mortar-shell')!,
      boss,
      world.player,
      world.arena,
    );
    kill(boss);
    press(world);
    expect(run.fall).toMatchObject({ enemyId: boss.def.id, x, y, age: 0 });
    expect(world.tally.bossFalls).toBe(1);
    // What the kill counts is counted at once.
    expect(world.tally.kills).toBe(1);
    expect(run.stats.kills).toBe(1);
    expect(world.enemyBullets.count).toBe(0);
    expect(world.shells).toHaveLength(0);
    expect([run.phase, run.lift, world.floor.items.length]).toEqual(['fighting', null, 0]);
    expect(takeSnapshot(world)).toBeNull();
    wait(world, total - 1);
    expect([run.phase, run.fall?.age, world.floor.items.length]).toEqual([
      'fighting',
      total - 1,
      0,
    ]);
    press(world);
    expect([run.phase, run.fall]).toEqual(['cleared', null]);
    expect(run.lift).toEqual(world.room.lift);
    expect(world.floor.items).toHaveLength(world.tuning.run.bossDrops);
    for (const item of world.floor.items) {
      expect(Math.hypot(item.x - x, item.y - y)).toBeCloseTo(boss.def.radius);
    }
    expect(world.tally.bossFalls).toBe(1);
  });

  it('leaves its parts whole on the floor, wherever it fell against cover or a wall', () => {
    const cover = [{ x: 500, y: 300, w: 80, h: 80 }];
    const { ringRadius: ring } = openRoom().tuning.salvage;
    for (const id of BOSSES) {
      const { radius } = openRoom().content.enemies.get(id)!;
      for (const at of [
        { x: 580 + radius, y: 340 },
        { x: 500 - radius, y: 340 },
        { x: 1176 - radius, y: 500 },
        { x: 24 + radius, y: 24 + radius },
      ]) {
        const { world, run } = makeRun(7);
        world.arena = openRoom({ cover }).arena;
        dropBossParts(world, run, { ...at, def: world.content.enemies.get(id)! }, statsOf(world));
        const { items } = world.floor;
        expect(items).toHaveLength(world.tuning.run.bossDrops);
        for (const { x, y } of items) {
          const where = `${id} from ${at.x},${at.y}: ${x},${y}`;
          expect(circleTouchesRect(x, y, ring - 1, cover[0]!), where).toBe(false);
          expect(isCircleInRect({ x, y }, ring - 1, world.arena.floor), where).toBe(true);
        }
        const [one, two] = items;
        expect(Math.hypot(one!.x - two!.x, one!.y - two!.y)).toBeGreaterThanOrEqual(ring);
      }
    }
  });

  it('lets nothing hurt you, but lets you move, dash and shoot', () => {
    const { world, run, boss } = atBoss(2);
    kill(boss);
    press(world);
    const { player } = world;
    const lost = player.armour.lost;
    const shots = world.tally.shots;
    const startX = player.x;
    for (let n = 0; n < 50; n++) {
      // Hit by a bullet, a shell and heat, each step.
      spawnBullet(world.enemyBullets, player.x, player.y, 0, 10, 8);
      player.weapon.heat.burns = true;
      step(world, { ...NO_INPUT, moveX: 1, fire: true, aimAt: { x: player.x + 100, y: player.y } });
    }
    expect(player.armour.lost).toBe(lost);
    expect(isDown(player.armour)).toBe(false);
    expect(run.stats.lastHit).toBeNull();
    expect(player.x).toBeGreaterThan(startX);
    expect(world.tally.shots).toBeGreaterThan(shots);
    expect(run.fall).not.toBeNull();
  });

  it('keeps the doors locked until it is over', () => {
    const { world, run, boss } = atBoss(3);
    kill(boss);
    press(world);
    expect(run.phase).toBe('fighting');
    wait(world, 20);
    expect(run.phase).toBe('fighting');
    expect(run.rooms[run.roomId]!.cleared).toBe(false);
  });

  it('happens in the same step as before with bossFallMs at 0', () => {
    const { world, run, boss } = atBoss(1, 0);
    kill(boss);
    press(world);
    expect([run.phase, run.fall]).toEqual(['cleared', null]);
    expect(world.floor.items).toHaveLength(world.tuning.run.bossDrops);
    expect(world.tally.bossFalls).toBe(1);
  });

  it('is settled at once when your mech is down as the boss dies, and the run is then lost', () => {
    const { world, run, boss } = atBoss(4);
    world.player.armour.downFor = 0;
    kill(boss);
    press(world);
    expect([run.phase, run.fall]).toEqual(['cleared', null]);
    wait(world, 600);
    expect(run.ended).toBe('lost');
  });

  it('leaves the sandbox as it was: no fall, parts by the old chance, no run', () => {
    const world = openRoom({ you: { x: 100, y: 100 } });
    const boss = put(world, 'gatekeeper', { x: 600, y: 450 });
    kill(boss);
    play(world, 1);
    expect(world.run).toBeNull();
    expect(world.enemies).toHaveLength(0);
    expect(world.tally.bossFalls).toBe(0);
    expect(world.tally.kills).toBe(1);
  });

  it('counts a volatile elite that dies with it as nothing that hurts you', () => {
    const { world, run, boss } = atBoss(5);
    const flare = put(
      world,
      'husk',
      { x: world.player.x + 60, y: world.player.y },
      { trait: 'volatile' },
    );
    world.tuning.enemies.warmupMs = 0;
    kill(boss);
    kill(flare);
    press(world);
    expect(run.fall).not.toBeNull();
    expect(world.enemyBullets.count).toBe(0);
  });
});
