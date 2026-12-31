import { describe, expect, it } from 'vitest';
import { putPart, type Build } from '../../src/sim/build';
import { spawnBullet } from '../../src/sim/bullets';
import { isOverheated } from '../../src/sim/heat';
import { snapShare } from '../../src/sim/heatQuirks';
import { quarryOf } from '../../src/sim/decoys';
import { onKills } from '../../src/sim/hitQuirks';
import { NO_INPUT } from '../../src/sim/player';
import { pipsLeft } from '../../src/sim/armour';
import { statsOf, step, type World } from '../../src/sim/world';
import { openRoom } from './foes';
import { strip } from './oddParts';
import { addTarget, hold, rest, right } from './shootingRange';

/** What the upgrades in src/data/upgrades/cores.json do, each as its line says. */

/** A quiet room, you in its middle with the autocannon in one hand, and nothing can hurt you. */
function room(core: string, extra: Partial<Build> = {}): World {
  const world = openRoom({ you: { x: 600, y: 450 } });
  strip(world);
  putPart(world.player.build, 'core', core);
  putPart(world.player.build, 'rightArm', 'autocannon');
  for (const [slot, id] of Object.entries(extra)) putPart(world.player.build, slot as 'legs', id);
  return world;
}

/** One step with the trigger held and both guns ready, so that a shot is fired in it. */
function hit(world: World): void {
  for (const gun of Object.values(world.player.weapon.guns)) gun.reload = 0;
  step(world, right(world, true));
}
const heatOf = (world: World) => world.player.weapon.heat;
/** The most damage any bullet of yours has. */
const damageOf = ({ playerBullets: b }: World): number => Math.max(...b.damage.slice(0, b.count));

describe('the fission core’s flashpoint', () => {
  it('bursts when it overheats, clearing the bullets near you and hurting what is near, then locks', () => {
    for (const core of ['fission-core^flashpoint', 'fission-core']) {
      const world = room(core);
      const near = addTarget(world, 80, 40, 60);
      const far = addTarget(world, 400, 40, 60);
      spawnBullet(world.enemyBullets, world.player.x - 70, world.player.y, 0, 0, 5);
      spawnBullet(world.enemyBullets, world.player.x, world.player.y - 400, 0, 0, 5);
      heatOf(world).value = 99;
      hit(world);
      const burst = core.endsWith('flashpoint');
      expect(isOverheated(heatOf(world))).toBe(true);
      expect([near.harm, far.harm]).toEqual([burst ? 5 : 0, 0]);
      expect(world.enemyBullets.count).toBe(burst ? 1 : 2);
      expect(world.blasts).toHaveLength(burst ? 1 : 0);
    }
  });

  it('bursts as well when it is a skate that overheats it', () => {
    const world = room('fission-core^flashpoint', { legs: 'hover-legs^skate' });
    const press = { ...NO_INPUT, moveX: 1, dashHeld: true };
    step(world, { ...press, dash: true });
    for (let k = 0; k < 400 && !isOverheated(heatOf(world)); k++) step(world, press);
    expect(world.tally.blasts).toBe(1);
  });

  it('does not burst for any heat short of the limit', () => {
    const world = room('fission-core^flashpoint');
    const near = addTarget(world, 80, 40, 60);
    heatOf(world).value = 50;
    hit(world);
    expect(near.harm).toBe(0);
  });
});

describe('the fission core’s slow burn', () => {
  it('hits harder the hotter you run', () => {
    const world = room('fission-core^slowburn');
    const plain = room('fission-core');
    const shot = (w: World, heat: number): number => {
      w.playerBullets.count = 0;
      heatOf(w).value = heat;
      hit(w);
      return damageOf(w);
    };
    expect(shot(world, 0)).toBe(shot(plain, 80));
    expect(shot(world, 50) / shot(world, 0)).toBeCloseTo(1.4, 1);
    expect(shot(world, 90)).toBeGreaterThan(shot(world, 50));
    expect(shot(plain, 90)).toBe(shot(plain, 0));
  });

  it('makes a mortar’s shell land harder too, though its damage is its landing’s', () => {
    const lands = (core: string, heat: number): number => {
      const world = room(core, { rightArm: 'siege-mortar' });
      heatOf(world).value = heat;
      hit(world);
      return world.shells[0]!.damage;
    };
    const plain = lands('fission-core', 50);
    expect(lands('fission-core^slowburn', 50)).toBeCloseTo(plain * 1.4, 1);
    expect(lands('fission-core^slowburn', 0) / plain).toBeCloseTo(1, 1);
  });

  it('starts cooling later', () => {
    const [slow, plain] = [room('fission-core^slowburn'), room('fission-core')];
    for (const world of [slow, plain]) {
      heatOf(world).value = 60;
      hit(world);
      rest(world, 40);
    }
    // 40 steps is 670 ms: the plain core has cooled, the other has not begun.
    expect(heatOf(plain).value).toBeLessThan(heatOf(slow).value - 5);
  });
});

describe('the overclocked core’s redline', () => {
  it('goes on firing at half rate at the limit, where it would have locked', () => {
    const world = room('overclocked-core^redline');
    const plain = room('overclocked-core');
    heatOf(plain).value = 149;
    hold(plain, 30);
    expect(isOverheated(heatOf(plain))).toBe(true);
    const free = room('overclocked-core');
    hold(free, 40);
    const open = free.tally.shots;
    heatOf(world).value = 149;
    let locked = false;
    for (let k = 0; k < 60; k++) {
      hold(world, 1);
      locked ||= isOverheated(heatOf(world));
    }
    expect(locked).toBe(false);
    expect(heatOf(world).value).toBe(statsOf(world).heat.capacity);
    const before = world.tally.shots;
    hold(world, 120);
    // Half the rate it fired at below the limit, which was `open` in 40 steps.
    expect(world.tally.shots - before).toBeCloseTo((open / 40) * 120 * 0.5, -1);
  });

  it('is at full rate again once it has cooled', () => {
    const world = room('overclocked-core^redline');
    heatOf(world).value = 149;
    hold(world, 60);
    rest(world, 240);
    expect(heatOf(world).value).toBeLessThan(120);
    const before = world.tally.shots;
    hold(world, 30);
    const fresh = room('overclocked-core');
    hold(fresh, 30);
    expect(world.tally.shots - before).toBe(fresh.tally.shots);
  });
});

describe('the overclocked core’s dump valve', () => {
  it('throws heat off as a spray behind you when you dash', () => {
    const world = room('overclocked-core^dumpvalve');
    heatOf(world).value = 100;
    step(world, { ...NO_INPUT, moveX: 1, dash: true });
    const bullets = world.playerBullets;
    expect(bullets.count).toBe(7);
    // Behind: it went right, so they fly left.
    for (let i = 0; i < bullets.count; i++) expect(bullets.vx[i]).toBeLessThan(0);
    expect(heatOf(world).value).toBeLessThan(60);
  });

  it('does nothing while you are cool, and hits harder for more heat', () => {
    const cool = room('overclocked-core^dumpvalve');
    heatOf(cool).value = 40;
    step(cool, { ...NO_INPUT, moveX: 1, dash: true });
    expect(cool.playerBullets.count).toBe(0);
    const [warm, hot] = [room('overclocked-core^dumpvalve'), room('overclocked-core^dumpvalve')];
    heatOf(warm).value = 80;
    heatOf(hot).value = 140;
    for (const world of [warm, hot]) step(world, { ...NO_INPUT, moveX: 1, dash: true });
    expect(damageOf(hot)).toBeGreaterThan(damageOf(warm));
  });
});

describe('the cold core’s cold snap', () => {
  /** Fires once with this much heat on, then rests this many steps. */
  const ease = (world: World, heat: number, steps: number): void => {
    heatOf(world).value = heat;
    hit(world);
    rest(world, steps);
  };

  it('makes the next volley of each arm three once you have cooled right down from over half', () => {
    const world = room('cold-core^coldsnap', { leftArm: 'autocannon' });
    ease(world, 60, 10);
    // Cooler, but not right down: nothing is owed yet, and it shows how far there is to go.
    expect(world.player.frame.triple.leftArm).toBe(false);
    expect(snapShare(world, statsOf(world))).toBeGreaterThanOrEqual(0);
    rest(world, 90);
    expect(heatOf(world).value).toBe(statsOf(world).heat.floor);
    expect(world.player.frame.triple).toMatchObject({ leftArm: true, rightArm: true, head: false });
    expect(snapShare(world, statsOf(world))).toBe(1);
    const before = world.tally.armShots.leftArm;
    hold(world, 10);
    // Three volleys from the left arm in the time the plain gun fires twice.
    const plain = room('cold-core', { leftArm: 'autocannon' });
    hold(plain, 10);
    expect(world.tally.armShots.leftArm - before).toBe(3);
    expect(plain.tally.armShots.leftArm).toBe(2);
    // Only that one.
    hold(world, 30);
    expect(Object.values(world.player.frame.triple)).toEqual([false, false, false, false]);
    expect(snapShare(world, statsOf(world))).toBeNull();
  });

  it('shows nothing for arms that have no volley to repeat, and forgets it as they cool', () => {
    for (const arm of ['arc-blade', 'missile-pod^painted']) {
      const world = room('cold-core^coldsnap', { leftArm: arm, rightArm: null });
      expect(world.content.parts.has(arm)).toBe(true);
      ease(world, 60, 10);
      expect(world.player.frame.hot, arm).toBe(true);
      expect(snapShare(world, statsOf(world)), arm).toBeNull();
      const { rings } = world.tally;
      rest(world, 90);
      expect(heatOf(world).value).toBe(statsOf(world).heat.floor);
      expect(world.player.frame.hot, arm).toBe(false);
      expect(Object.values(world.player.frame.triple)).toEqual([false, false, false, false]);
      expect(snapShare(world, statsOf(world)), arm).toBeNull();
      expect(world.tally.rings, arm).toBe(rings);
    }
  });

  it('owes nothing for heat under half, nor for an overheat, which drains by itself', () => {
    const world = room('cold-core^coldsnap');
    ease(world, 30, 120);
    expect(heatOf(world).value).toBe(0);
    expect(world.player.frame.triple.rightArm).toBe(false);
    const locked = room('cold-core^coldsnap');
    ease(locked, 84.5, 1);
    expect(isOverheated(heatOf(locked))).toBe(true);
    rest(locked, 120);
    expect(heatOf(locked).value).toBe(0);
    expect(locked.player.frame.triple.rightArm).toBe(false);
  });

  it('forgets what it owed when another core takes its place', () => {
    const world = room('cold-core^coldsnap');
    ease(world, 60, 100);
    expect(world.player.frame.triple.rightArm).toBe(true);
    putPart(world.player.build, 'core', 'cold-core');
    const before = world.tally.armShots.rightArm;
    hold(world, 5);
    expect(world.tally.armShots.rightArm - before).toBe(1);
  });
});

describe('the cold core’s still air', () => {
  it('slows enemy bullets close to you while you run cool', () => {
    const world = room('cold-core^stillair');
    const fly = (heat: number, near: boolean): number => {
      heatOf(world).value = heat;
      world.enemyBullets.count = 0;
      const y = world.player.y + (near ? 60 : 300);
      const x = world.player.x - 50;
      spawnBullet(world.enemyBullets, x, y, 0, 600, 3, { damage: 1, range: Infinity, pierce: 0 });
      step(world, NO_INPUT);
      return world.enemyBullets.x[0]! - x;
    };
    heatOf(world).value = 0;
    // Near and cool, near and hot, far and cool: all at 10 px a step but the first.
    expect(fly(0, true)).toBeCloseTo(10 * 0.55, 1);
    expect(fly(60, true)).toBeCloseTo(10, 1);
    expect(fly(0, false)).toBeCloseTo(10, 1);
  });
});

describe('the bastion core’s shed plate', () => {
  /** A bullet that will hit you on the next step. */
  const strike = (world: World): void => {
    spawnBullet(world.enemyBullets, world.player.x, world.player.y, 0, 0, 5);
    step(world, NO_INPUT);
  };

  it('throws its plate outward when a pip goes, and the plates eat bullets and hurt what they meet', () => {
    const world = room('bastion-core^shedplate');
    world.invulnerable = false;
    strike(world);
    const { player, playerBullets: plates } = world;
    expect(pipsLeft(player.armour, statsOf(world).armour)).toBe(4);
    expect(plates.count).toBe(6);
    // Bullets in the way of one go, and what it meets is hurt.
    // The plates leave at -90, -30, 30, 90, 150 and 210 degrees from where you aim.
    const target = addTarget(world, 104, 20, -60);
    const bullet = spawnBullet(world.enemyBullets, player.x + 52, player.y + 30, 0, 0, 5);
    expect(bullet).toBe(true);
    const before = world.enemyBullets.count;
    for (let k = 0; k < 40; k++) step(world, NO_INPUT);
    expect(world.enemyBullets.count).toBeLessThan(before);
    expect(target.harm).toBeGreaterThan(0);
  });

  it('throws none for a hit that takes no pip', () => {
    const world = room('bastion-core^shedplate');
    world.invulnerable = false;
    world.player.armour.lost = 5;
    strike(world);
    expect(world.playerBullets.count).toBe(0);
  });
});

describe('the bastion core’s rebuild', () => {
  it('puts back a pip for six kills without being hit', () => {
    const world = room('bastion-core^rebuild');
    const stats = statsOf(world);
    world.player.armour.lost = 2;
    onKills(world, stats, 5);
    expect(pipsLeft(world.player.armour, stats.armour)).toBe(3);
    onKills(world, stats, 1);
    expect(pipsLeft(world.player.armour, stats.armour)).toBe(4);
    onKills(world, stats, 6);
    expect(pipsLeft(world.player.armour, stats.armour)).toBe(5);
    // With none to mend it waits.
    onKills(world, stats, 6);
    expect(pipsLeft(world.player.armour, stats.armour)).toBe(5);
  });

  it('starts the count again when you are hit, and counts real kills', () => {
    const world = room('bastion-core^rebuild');
    world.invulnerable = false;
    world.player.armour.lost = 2;
    const kills = Array.from({ length: 6 }, (_, k) => addTarget(world, 150 + 30 * k, 1, 0));
    expect(kills).toHaveLength(6);
    // They stand in a line, and the gun goes through each in turn.
    for (let k = 0; k < 400 && world.tally.kills < 5; k++) hit(world);
    expect(world.player.frame.clean).toBe(world.tally.kills);
    spawnBullet(world.enemyBullets, world.player.x, world.player.y, 0, 0, 5);
    step(world, NO_INPUT);
    expect(world.player.frame.clean).toBe(0);
  });
});

describe('the skirmish core’s hunter', () => {
  it('gives back every dash for a kill', () => {
    for (const core of ['skirmish-core^hunter', 'skirmish-core']) {
      const world = room(core, { legs: 'sprint-legs' });
      step(world, { ...NO_INPUT, moveY: 1, dash: true });
      for (let k = 0; k < 14; k++) step(world, { ...NO_INPUT, moveY: 1 });
      step(world, { ...NO_INPUT, moveY: 1, dash: true });
      for (let k = 0; k < 14; k++) step(world, NO_INPUT);
      expect(world.player.dash.spent).toBe(2);
      addTarget(world, 150, 1);
      for (let k = 0; k < 30 && world.tally.kills === 0; k++) hit(world);
      expect(world.tally.kills).toBe(1);
      expect(world.player.dash.spent).toBe(core.endsWith('hunter') ? 0 : 2);
      // The stage shows them coming from what fell.
      if (core.endsWith('hunter')) expect(world.blasts.at(-1)!.from).toBeDefined();
    }
  });
});

describe('the skirmish core’s wager', () => {
  it('makes the arms hit harder for each near miss, until something hits you', () => {
    const world = room('skirmish-core^wager');
    world.invulnerable = false;
    const shot = (): number => {
      world.playerBullets.count = 0;
      heatOf(world).value = 0;
      hit(world);
      return damageOf(world);
    };
    const first = shot();
    // A bullet that passes close by, as two of them do.
    for (let k = 0; k < 2; k++) {
      const { x, y } = world.player;
      spawnBullet(world.enemyBullets, x - 60, y + 14, 0, 900, 3, {
        damage: 1,
        range: 200,
        pierce: 0,
      });
      for (let i = 0; i < 20; i++) step(world, NO_INPUT);
    }
    expect(world.player.frame.misses).toBe(2);
    expect(shot() / first).toBeCloseTo(1.3, 2);
    spawnBullet(world.enemyBullets, world.player.x, world.player.y, 0, 0, 5);
    step(world, NO_INPUT);
    expect(world.player.frame.misses).toBe(0);
    expect(shot()).toBe(first);
  });

  it('stops at its most', () => {
    const world = room('skirmish-core^wager');
    world.player.frame.misses = 100;
    expect(quarryOf(world)).toBe(world.player);
    heatOf(world).value = 0;
    hit(world);
    expect(damageOf(world)).toBeCloseTo(1.9, 5);
  });
});
