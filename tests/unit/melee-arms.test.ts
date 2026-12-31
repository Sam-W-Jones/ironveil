import { describe, expect, it } from 'vitest';
import { ballShare } from '../../src/sim/ball';
import { bodyFits } from '../../src/sim/body';
import { spawnBullet } from '../../src/sim/bullets';
import { stopsFrom } from '../../src/sim/enemyHits';
import { isStaggered } from '../../src/sim/stagger';
import { statsOf, type World } from '../../src/sim/world';
import { act, acts, add, blowOf, far, ring, until } from './meleeRange';
import { addTarget } from './shootingRange';

/** The five melee arms of Phase 12, each as its words say. */

const FIRE = { fire: true };
const traits = { damage: 1, range: Infinity, pierce: 0, hollow: false };

/** A block of cover, from the mech's centre. */
function block(world: World, dx: number, dy: number, w: number, h: number): void {
  const { x, y } = world.player;
  world.arena = { ...world.arena, cover: [{ x: x + dx, y: y + dy, w, h }] };
}

describe('the wrecking ball', () => {
  const ball = (world: World) => world.player.weapon.guns.leftArm.ball;
  const isWound = (world: World): boolean =>
    ballShare(ball(world), statsOf(world).guns.leftArm!.ball!) === 1;

  it('swings round you while you hold fire, wider and harder the longer it goes', () => {
    const world = ring({ leftArm: 'wrecking-ball' });
    const all = [0, 1, 2, 3].map((k) => {
      const enemy = addTarget(world, 0, 10_000);
      enemy.x = world.player.x + Math.cos(k * (Math.PI / 2)) * 70;
      enemy.y = world.player.y + Math.sin(k * (Math.PI / 2)) * 70;
      enemy.def.moveSpeed = 0;
      return enemy;
    });
    acts(world, 10, FIRE);
    const near = far(ball(world).weights[0]!, world.player);
    acts(world, 70, FIRE);
    const soon = all.map(({ harm }) => harm);
    acts(world, 200, FIRE);
    expect(far(ball(world).weights[0]!, world.player)).toBeGreaterThan(near + 25);
    // Behind you as well as before you.
    for (const [i, enemy] of all.entries()) {
      expect(enemy.harm).toBeGreaterThan(soon[i]! * 2);
    }
  });

  it('strikes each enemy once a turn', () => {
    const world = ring({ leftArm: 'wrecking-ball' });
    const enemy = addTarget(world, 80, 10_000);
    until(world, () => isWound(world), FIRE);
    // From one strike to half a turn after the third that follows it.
    const before = world.tally.enemyHits;
    until(world, () => world.tally.enemyHits > before, FIRE);
    const { turned } = ball(world);
    const hits = world.tally.enemyHits;
    until(world, () => ball(world).turned >= turned + 7 * Math.PI, FIRE);
    expect(world.tally.enemyHits - hits).toBe(3);
    expect(enemy.harm).toBeGreaterThan(0);
  });

  it('flies where you point when you let go, strikes on the way out and back, and comes home', () => {
    const world = ring({ leftArm: 'wrecking-ball' });
    const enemy = addTarget(world, 180, 10_000);
    until(world, () => isWound(world), FIRE, { x: 220, y: 0 });
    expect(enemy.harm).toBe(0);
    let most = 0;
    act(world, {}, { x: 220, y: 0 });
    until(world, () => {
      const [weight] = ball(world).weights;
      if (weight) most = Math.max(most, weight.x - world.player.x);
      return ball(world).weights.length === 0;
    });
    expect(most).toBeGreaterThan(200);
    expect(most).toBeLessThan(240);
    expect(world.tally.enemyHits).toBe(2);
  });

  it('never goes through cover, swung or thrown', () => {
    const world = ring({ leftArm: 'wrecking-ball' });
    block(world, 50, -200, 40, 400);
    const behind = addTarget(world, 130, 10_000);
    until(
      world,
      () => {
        for (const { x } of ball(world).weights) expect(x).toBeLessThan(world.player.x + 41);
        return ball(world).turned > 30;
      },
      FIRE,
    );
    act(world);
    until(world, () => {
      for (const { x } of ball(world).weights) expect(x).toBeLessThan(world.player.x + 41);
      return ball(world).weights.length === 0;
    });
    expect(behind.harm).toBe(0);
  });

  it('only falls if you let go at once', () => {
    const world = ring({ leftArm: 'wrecking-ball' });
    acts(world, 5, FIRE);
    act(world);
    expect(ball(world).thrown).toBeNull();
    expect(ball(world).weights).toHaveLength(0);
  });
});

describe('the rip saw', () => {
  const saw = (world: World) => world.player.weapon.guns.leftArm.saw;

  it('cuts for as long as it is held against something, and hurts more the longer it bites', () => {
    const world = ring({ leftArm: 'rip-saw' });
    const enemy = addTarget(world, 50, 10_000);
    const cut = (steps: number): number => {
      const before = enemy.harm;
      for (let i = 0; i < steps; i++) {
        world.player.weapon.heat.value = 0;
        act(world, FIRE);
      }
      return enemy.harm - before;
    };
    const first = cut(30);
    cut(120);
    expect(cut(30)).toBeGreaterThan(first * 2);
  });

  it('costs no heat while it runs free, and soon loses its bite', () => {
    const world = ring({ leftArm: 'rip-saw' });
    act(world, FIRE);
    const { value } = world.player.weapon.heat;
    saw(world).bite = 60;
    acts(world, 30, FIRE);
    expect(world.player.weapon.heat.value).toBeLessThanOrEqual(value);
    expect(saw(world).bite).toBe(0);
  });

  it('takes you along with what it is in', () => {
    const world = ring({ leftArm: 'rip-saw' });
    // An elite, which no saw staggers, and which backs away from you.
    const elite = add(world, 'lancer', 50, 0, { health: 1e6 });
    (elite.traits as unknown[]).push({
      ...world.content.elites.values().next().value!,
      burst: undefined,
    });
    acts(world, 20, FIRE);
    expect(saw(world).on).toBe(elite.id);
    const at = { x: elite.x, y: elite.y };
    for (let i = 0; i < 90; i++) {
      world.player.weapon.heat.value = 0;
      act(world, FIRE, { x: elite.x - world.player.x, y: elite.y - world.player.y });
    }
    expect(far(elite, at)).toBeGreaterThan(60);
    expect(far(elite, world.player)).toBeLessThan(50);
    // Never so close that its touch hurts.
    expect(world.tally.playerHits).toBe(0);
  });

  it('only grinds on a plate that faces you', () => {
    const world = ring({ leftArm: 'rip-saw' });
    const plated = add(world, 'bulwark', 50, 0, { moveSpeed: 0 });
    expect(stopsFrom(plated, world.player)).toBe(true);
    acts(world, 30, FIRE);
    expect(plated.harm).toBe(0);
    expect(plated.sincePlateHit).toBe(0);
  });
});

describe('the pile driver', () => {
  const full = 51;

  it('strikes the nearest enemy in front, harder the longer it was drawn back', () => {
    const blow = (steps: number): number => {
      const world = ring({ leftArm: 'pile-driver' });
      const enemy = addTarget(world, 60, 10_000);
      const second = addTarget(world, 84, 10_000);
      acts(world, steps, FIRE);
      expect(enemy.harm).toBe(0);
      acts(world, 2);
      expect(second.harm).toBe(0);
      return enemy.harm;
    };
    expect(blow(full)).toBe(blowOf('pile-driver'));
    expect(blow(25)).toBeLessThan(blowOf('pile-driver') / 2 + 1);
    expect(blow(5)).toBe(0);
  });

  it('throws what it hits, and a wall behind hurts it again', () => {
    const struck = (wall: boolean) => {
      const world = ring({ leftArm: 'pile-driver' });
      if (wall) block(world, 130, -100, 40, 200);
      const enemy = addTarget(world, 60, 10_000);
      acts(world, full, FIRE);
      acts(world, 40);
      return { harm: enemy.harm, gone: enemy.x - world.player.x - 60, world, enemy };
    };
    const open = struck(false);
    expect(open.harm).toBe(blowOf('pile-driver'));
    expect(open.gone).toBeGreaterThan(120);
    const hard = struck(true);
    expect(hard.harm).toBe(blowOf('pile-driver') + 10);
    expect(hard.world.tally.slams).toBe(1);
    expect(bodyFits(hard.enemy, hard.enemy.def.radius, hard.world.arena)).toBe(true);
  });

  it('goes off by itself if you hold it too long', () => {
    const world = ring({ leftArm: 'pile-driver' });
    const enemy = addTarget(world, 60, 10_000);
    acts(world, full + 20, FIRE);
    expect(enemy.harm).toBe(0);
    acts(world, 10, FIRE);
    expect(enemy.harm).toBe(blowOf('pile-driver'));
  });
});

describe('the grapple', () => {
  const hook = (world: World) => world.player.weapon.guns.leftArm.hook;

  it('pulls a small enemy to you and strikes it', () => {
    const world = ring({ leftArm: 'grapple' });
    const husk = add(world, 'husk', 220, 0, { health: 1000 });
    act(world, FIRE);
    const { x } = world.player;
    let near = Infinity;
    until(world, () => {
      near = Math.min(near, far(husk, world.player));
      return world.tally.hookStrikes > 0;
    });
    expect(husk.harm).toBe(blowOf('grapple'));
    expect(near).toBeLessThan(60);
    expect(world.player.x).toBe(x);
    expect(isStaggered(husk)).toBe(true);
    expect(world.tally.playerHits).toBe(0);
  });

  it('gets round the plate of what it pulls in', () => {
    const world = ring({ leftArm: 'grapple' });
    const plated = add(world, 'bulwark', 200, 0, { health: 1000 });
    act(world, FIRE);
    until(world, () => world.tally.hookStrikes > 0);
    expect(plated.harm).toBe(blowOf('grapple'));
  });

  it('pulls you to a large one, and strikes it', () => {
    const world = ring({ leftArm: 'grapple' });
    const boss = add(world, 'gatekeeper', 260, 0, { moveSpeed: 0 });
    const { x } = boss;
    act(world, FIRE);
    until(world, () => world.tally.hookStrikes > 0);
    expect(boss.x).toBe(x);
    expect(boss.harm).toBe(blowOf('grapple'));
    expect(far(boss, world.player)).toBeLessThan(46 + 14 + 8);
    expect(world.player.haul).toBeNull();
    expect(world.tally.playerHits).toBe(0);
  });

  it('pulls you to a wall, and no farther', () => {
    const world = ring({ leftArm: 'grapple' });
    block(world, 200, -100, 40, 200);
    const { x } = world.player;
    act(world, FIRE);
    until(world, () => hook(world).phase === 'haul');
    until(world, () => hook(world).phase === null);
    expect(world.player.x - x).toBeCloseTo(200 - 14, 0);
    expect(bodyFits(world.player, statsOf(world).player.bodyRadius, world.arena)).toBe(true);
  });

  it('comes home with nothing if it meets nothing, and is lost to a dash', () => {
    const world = ring({ leftArm: 'grapple' });
    world.arena = { ...world.arena, floor: { ...world.arena.floor, w: 5000 } };
    act(world, FIRE);
    until(world, () => hook(world).phase === null);
    expect(world.tally.hookBites).toBe(0);
    block(world, 250, -100, 40, 200);
    acts(world, 40);
    act(world, FIRE);
    until(world, () => world.player.haul !== null);
    act(world, { dash: true, moveY: 1 });
    expect(world.player.haul).toBeNull();
    act(world);
    expect(hook(world).phase).toBeNull();
  });
});

describe('the shock maul', () => {
  it('comes down where you point a moment later, and its ring clears bullets, hurts and staggers', () => {
    const world = ring({ leftArm: 'shock-maul' });
    const { x, y } = world.player;
    const husk = add(world, 'husk', 70, 60, { health: 1000 });
    spawnBullet(world.enemyBullets, x + 70, y + 40, 0, 0, 3, traits);
    spawnBullet(world.enemyBullets, x - 60, y, 0, 0, 3, traits);
    act(world, FIRE, { x: 70, y: 0 });
    acts(world, 10, {}, { x: 70, y: 0 });
    expect(world.enemyBullets.count).toBe(2);
    until(world, () => world.tally.maulLandings > 0, {}, { x: 70, y: 0 });
    expect(world.enemyBullets.count).toBe(1);
    expect(husk.harm).toBe(blowOf('shock-maul'));
    expect(isStaggered(husk)).toBe(true);
    acts(world, 10);
    expect(husk.y - y).toBeGreaterThan(70);
  });

  it('reaches no farther than its handle, nor through cover', () => {
    const world = ring({ leftArm: 'shock-maul' });
    const { x } = world.player;
    act(world, FIRE, { x: 400, y: 0 });
    until(world, () => world.blows.length > 0, {}, { x: 400, y: 0 });
    expect(world.blows[0]!.x - x).toBeCloseTo(84, 0);
    block(world, 40, -100, 20, 200);
    const behind = addTarget(world, 80, 100);
    acts(world, 100);
    act(world, FIRE);
    until(world, () => world.tally.maulLandings === 2);
    expect(world.blows.at(-1)!.x - x).toBeLessThanOrEqual(40);
    expect(behind.harm).toBe(0);
  });
});

describe('every melee arm', () => {
  it('gives guard for its hits, and offline neither guard nor stagger', () => {
    for (const id of [
      'arc-blade',
      'wrecking-ball',
      'rip-saw',
      'pile-driver',
      'grapple',
      'shock-maul',
    ]) {
      for (const offline of [false, true]) {
        const world = ring({ leftArm: id });
        act(world);
        world.player.guard.segments = 0;
        world.player.armour.offline.leftArm = offline;
        const husk = add(world, 'husk', 60, 0, { health: 1e6, moveSpeed: 0, contactDamage: 0 });
        let staggered = false;
        for (let i = 0; i < 600; i++) {
          world.player.weapon.heat.value = 0;
          // A pile driver has to be let go.
          act(world, { fire: i % 80 < 70 });
          staggered ||= isStaggered(husk);
          if (i % 80 === 79) Object.assign(husk, { x: world.player.x + 60, y: world.player.y });
        }
        expect(husk.harm, `${id} ${offline}`).toBeGreaterThan(0);
        // A line holds what it pulls still, whether or not it works.
        if (id !== 'grapple') expect(staggered, `${id} ${offline}`).toBe(!offline);
        expect(world.tally.guardGained > 0, `${id} ${offline}`).toBe(!offline);
      }
    }
  });
});
