import { describe, expect, it } from 'vitest';
import type { Build } from '../../src/sim/build';
import { spawnBullet } from '../../src/sim/bullets';
import { healthOf } from '../../src/sim/enemies';
import { rebuildArena } from '../../src/sim/room';
import { statsOf, type World } from '../../src/sim/world';
import { distance, put } from './foes';
import { dummy, hold, strangeRoom } from './strangeFit';

/** The couplings between parts of different kinds: what each one's line says, it does. */

const held = (world: World): string[] => statsOf(world).couplings.map(({ def }) => def.id);
const aimAt = { x: 1000, y: 450 };

/** Steps with these keys until something is so, or fails. */
function until(world: World, keys: Parameters<typeof hold>[1], met: () => boolean): number {
  for (let k = 1; k <= 400; k++) {
    hold(world, keys);
    if (met()) return k;
  }
  throw new Error('it never came');
}

describe('Reel in', () => {
  const PAIR = { leftArm: 'grapple', rightArm: 'scattergun' };
  /** Throws the hook at a target with the trigger pressed for one step, and waits for it to be struck. */
  function reel(parts: Partial<Build>, anchored = false) {
    const world = strangeRoom({ ...parts });
    const target = dummy(world, 520, 450);
    if (anchored) Object.assign(target.def, { move: { kind: 'stand' } });
    hold(world, { aimAt, fire: true });
    const shots = world.tally.armShots.rightArm;
    until(world, { aimAt }, () => world.tally.hookStrikes > 0);
    const { harm } = target;
    const heat = world.player.weapon.heat.value;
    hold(world, { aimAt }, 20);
    return { world, blast: target.harm - harm, heat, more: world.tally.armShots.rightArm - shots };
  }

  it('meets what the hook brings to you with a blast, for no heat and with no press', () => {
    const { world, blast, more, heat } = reel(PAIR);
    expect(held(world)).toEqual(['reelin']);
    expect(more).toBe(1);
    // Nearly every pellet strikes, so near.
    expect(blast).toBeGreaterThanOrEqual(6);
    expect(world.player.weapon.heat.value).toBeLessThanOrEqual(heat);
  });

  it('meets what the hook brings you to as well', () => {
    const { more, blast } = reel(PAIR, true);
    expect(more).toBe(1);
    expect(blast).toBeGreaterThanOrEqual(6);
  });

  it('meets one with a plate behind it, which the line has turned about', () => {
    const world = strangeRoom({ ...PAIR });
    const plated = put(world, 'bulwark', { x: 480, y: 450 });
    const def = { ...plated.def, health: 200 };
    Object.assign(plated, { stun: 1e9, facing: Math.PI, def });
    hold(world, { aimAt, fire: true });
    until(world, { aimAt }, () => world.tally.hookStrikes > 0);
    const { harm } = plated;
    hold(world, { aimAt }, 20);
    expect(plated.harm - harm).toBeGreaterThanOrEqual(6);
  });

  it('comes though the hook’s own blow has killed it, and goes on to what stands behind', () => {
    const world = strangeRoom({ ...PAIR });
    const weak = put(world, 'gnat', { x: 480, y: 450 });
    const behind = dummy(world, 530, 450);
    hold(world, { aimAt, fire: true });
    world.playerBullets.count = 0;
    until(world, { aimAt }, () => world.tally.hookStrikes > 0);
    expect(world.enemies).not.toContain(weak);
    const { harm } = behind;
    hold(world, { aimAt }, 40);
    expect(world.tally.moments.greet).toBe(1);
    expect(behind.harm).toBeGreaterThan(harm);
  });

  it('fires though the heat has locked your arms, and not without the hook', () => {
    const world = strangeRoom({ ...PAIR });
    dummy(world, 520, 450);
    hold(world, { aimAt, fire: true });
    const shots = world.tally.armShots.rightArm;
    Object.assign(world.player.weapon.heat, { value: 1e4, lockAge: 0 });
    // Early in the lockout, wherever the hook has got to.
    const lock = (): void => void (world.player.weapon.heat.lockAge = 0);
    until(world, { aimAt }, () => (lock(), world.tally.hookStrikes > 0));
    hold(world, { aimAt }, 2);
    expect(world.player.weapon.heat.lockAge).not.toBeNull();
    expect(world.tally.armShots.rightArm).toBe(shots + 1);
    expect(statsOf(strangeRoom({ rightArm: 'scattergun' })).guns.rightArm?.greets).toBeUndefined();
  });
});

describe('Hard frost', () => {
  const PAIR = { core: 'cold-core', leftArm: 'shock-maul' };
  const at = { x: 370, y: 450 };
  const once = { damage: 1, range: 200, pierce: 0 };

  it('freezes what the maul staggers, and the next hit shatters it', () => {
    const world = strangeRoom(PAIR);
    const target = dummy(world, at.x, at.y);
    expect(held(world)).toEqual(['hardfrost']);
    hold(world, { aimAt: at, fire: true });
    until(world, { aimAt: at }, () => target.harm > 0);
    const { harm } = target;
    expect(target.frozen).toBeGreaterThan(60);
    expect(world.tally.moments.freeze).toBe(1);
    spawnBullet(world.playerBullets, target.x - 40, target.y, 0, 600, 3, once);
    hold(world, { aimAt: at }, 10);
    const { shatters } = statsOf(world).guns.leftArm!.maul!.frost!;
    expect(target.harm).toBe(harm + 1 + shatters);
    expect(target.frozen).toBe(0);
    expect(world.tally.moments.shatter).toBe(1);
    // Once only.
    spawnBullet(world.playerBullets, target.x - 40, target.y, 0, 600, 3, once);
    hold(world, { aimAt: at }, 10);
    expect(target.harm).toBe(harm + 2 + shatters);
  });

  it('thaws by itself, and then nothing shatters', () => {
    const world = strangeRoom(PAIR);
    const target = dummy(world, at.x, at.y);
    hold(world, { aimAt: at, fire: true });
    until(world, { aimAt: at }, () => target.frozen > 0);
    until(world, {}, () => target.frozen === 0);
    expect(target.brittle).toBe(0);
    expect(world.tally.moments.shatter).toBeUndefined();
  });

  it('does not freeze a boss', () => {
    const world = strangeRoom(PAIR);
    const boss = put(world, 'gatekeeper', { x: 420, y: 450 });
    hold(world, { aimAt: at, fire: true });
    until(world, { aimAt: at }, () => boss.harm > 0);
    expect([boss.frozen, boss.brittle]).toEqual([0, 0]);
  });

  it('has the second ring of an aftershock shatter what the first froze', () => {
    const world = strangeRoom({ ...PAIR, leftArm: 'shock-maul^aftershock' });
    const target = dummy(world, at.x, at.y);
    hold(world, { aimAt: at, fire: true });
    until(world, { aimAt: at }, () => world.tally.moments.shatter === 1);
    expect(target.frozen).toBe(0);
  });
});

describe('Pendulum', () => {
  const PAIR = { legs: 'hover-legs', leftArm: 'wrecking-ball' };

  /** Swings until it first flies, standing or walking, and dashing at one step of that. When it flew, how far you were thrown, and what it did. */
  function swing(legs: string, moveY: number, dashAt = -1) {
    const world = strangeRoom({ ...PAIR, legs });
    const { player, tally } = world;
    const { ball } = player.weapon.guns.leftArm;
    let flew = 0;
    for (; flew < 600 && tally.ballThrows === 0; flew++) {
      // There and back, so that the walk does not end at a wall.
      const way = moveY * (flew % 60 < 30 ? 1 : -1);
      hold(world, { aimAt, fire: true, moveY: way, dash: flew === dashAt });
    }
    expect(tally.ballThrows).toBe(1);
    const { carried } = ball;
    // In the way of it, and how far along that way you end.
    const from = { x: player.x, y: player.y };
    const way = Math.atan2(aimAt.y - from.y, aimAt.x - from.x);
    const [cos, sin] = [Math.cos(way), Math.sin(way)];
    const target = dummy(world, from.x + 170 * cos, from.y + 170 * sin);
    until(world, { aimAt, fire: true }, () => target.harm > 0);
    const { harm } = target;
    hold(world, { aimAt }, 40);
    const thrown = (player.x - from.x) * cos + (player.y - from.y) * sin;
    return { flew, carried, harm, thrown, world };
  }

  it('puts your speed into the weight, and the weight’s into you each time it flies', () => {
    const still = swing('hover-legs', 0);
    const walked = swing('hover-legs', 1);
    const dashed = swing('hover-legs', 1, walked.flew - 9);
    expect(held(still.world)).toEqual(['pendulum']);
    expect(still.carried).toBe(0);
    expect(walked.carried).toBeGreaterThan(0.2);
    expect(dashed.carried).toBeGreaterThan(walked.carried);
    expect(dashed.harm).toBeGreaterThan(still.harm);
    // Standing still, you are not carried toward what you fight.
    expect(still.thrown).toBeCloseTo(0, 6);
    expect(walked.thrown).toBeGreaterThan(20);
    expect(dashed.thrown).toBeGreaterThan(walked.thrown);
    expect(still.world.tally.moments.heave).toBeUndefined();
    expect(walked.world.tally.moments.heave).toBe(1);
  });

  it('is not there with other legs', () => {
    const { thrown, carried } = swing('siege-legs', 1);
    expect(carried).toBe(0);
    expect(Math.abs(thrown)).toBeLessThan(5);
  });
});

describe('Through-wall', () => {
  const PAIR = { legs: 'slip-legs', leftArm: 'pile-driver' };

  function drive(parts: Partial<Build>) {
    const world = strangeRoom(parts, { cover: [{ x: 320, y: 380, w: 72, h: 140 }] });
    world.player.x = world.player.prevX = 300;
    const behind = dummy(world, 412, 450);
    const farther = dummy(world, 450, 450);
    hold(world, { aimAt, fire: true });
    hold(world, { aimAt }, 2);
    return { world, harm: [behind.harm, farther.harm] };
  }

  it('strikes all that stands behind cover', () => {
    const { world, harm } = drive(PAIR);
    expect(held(world)).toEqual(['throughwall']);
    expect(harm).toEqual([12, 12]);
    expect(world.tally.moments.breach).toBe(1);
    expect(drive({ leftArm: 'pile-driver' }).harm).toEqual([0, 0]);
  });

  it('goes through a plate, and says nothing where there was no wall', () => {
    const world = strangeRoom(PAIR);
    const bulwark = put(world, 'bulwark', { x: 360, y: 450 });
    Object.assign(bulwark, { x: 360, y: 450, prevX: 360, prevY: 450 });
    const before = world.tally.plateHits;
    hold(world, { aimAt, fire: true });
    expect(bulwark.harm).toBeGreaterThan(0);
    expect(world.tally.plateHits).toBe(before);
    expect(world.tally.moments.breach).toBeUndefined();
  });
});

describe('Collapse', () => {
  const at = { x: 600, y: 450 };

  /** Throws the point, and then sets one burst off in its reach. */
  function open(other: Partial<Build>) {
    const world = strangeRoom({ leftArm: 'sinkhole', ...other });
    hold(world, { aimAt: at, fire: true });
    until(world, { aimAt: at }, () => world.sinks.some(({ flight }) => flight === 0));
    return world;
  }

  it('holds with anything that bursts, and nothing else', () => {
    const others = ['siege-mortar', 'autocannon^flakbelt', 'charge-lance^thunderhead'];
    for (const rightArm of [...others, 'wrecking-ball^demolition']) {
      expect(held(open({ rightArm })), rightArm).toEqual(['collapse']);
    }
    expect(held(open({ back: 'drone-cradle^expendable' }))).toEqual(['collapse']);
    for (const rightArm of ['autocannon', 'missile-pod'])
      expect(held(open({ rightArm }))).toEqual([]);
  });

  it('draws a burst in, and lets it out twice over', () => {
    const world = open({ rightArm: 'siege-mortar' });
    const { shells, playerBullets: yours } = world;
    until(world, { aimAt: at }, () => (world.sinks[0]?.bursts.length ?? 0) > 0);
    // The shell itself does its harm, and nothing has come out of it.
    expect(yours.count).toBe(0);
    expect(shells.length).toBeLessThanOrEqual(1);
    expect(world.sinks[0]!.bursts).toMatchObject([{ id: 'mortar-burst' }]);
    until(world, { aimAt: at }, () => world.sinks.length === 0);
    const { bulletsPerVolley } = world.content.patterns.get('mortar-burst')!;
    expect(yours.count).toBe(2 * bulletsPerVolley);
    expect(world.tally.moments).toMatchObject({ gather: 1, collapse: 1 });
  });

  it('leaves alone what bursts out of its reach', () => {
    const world = open({ rightArm: 'siege-mortar' });
    const { radius } = world.sinks[0]!.settings;
    world.shells.splice(0, Infinity, {
      ...world.shells[0]!,
      ...{ x1: at.x, y1: at.y + radius + 20 },
    });
    until(world, { aimAt: at }, () => world.playerBullets.count > 0);
    expect(world.sinks[0]?.bursts).toEqual([]);
  });

  it('takes a weight’s blow in too, with the force of your own', () => {
    const world = open({ rightArm: 'wrecking-ball^demolition' });
    const near = dummy(world, at.x + 60, at.y);
    const plain = open({ rightArm: 'siege-mortar' });
    plain.shells.length = 0;
    const other = dummy(plain, at.x + 60, at.y);
    world.sinks[0]!.bursts.push({ radius: 90, damage: 9 });
    for (const each of [world, plain]) until(each, {}, () => each.sinks.length === 0);
    expect(near.harm).toBe(other.harm + 2 * 9);
  });
});

describe('Blunderbuss', () => {
  const PAIR = { head: 'intake', leftArm: 'scattergun' };

  it('sends all you have taken in out with the next shot, spread over its arc', () => {
    const world = strangeRoom(PAIR);
    expect(held(world)).toEqual(['blunderbuss']);
    for (let k = 0; k < 9; k++) spawnBullet(world.enemyBullets, 370, 440 + k, 0, 0, 5);
    hold(world, { aimAt });
    expect(world.player.strange.intake.held).toHaveLength(9);
    const plain = strangeRoom({ leftArm: 'scattergun' });
    for (const each of [world, plain]) hold(each, { aimAt, fire: true });
    expect(world.player.strange.intake.held).toHaveLength(0);
    expect(world.playerBullets.count).toBe(plain.playerBullets.count + 9);
    const { vx, vy } = world.playerBullets;
    const angles = Array.from({ length: 9 }, (_, k) => {
      const i = plain.playerBullets.count + k;
      return (Math.atan2(vy[i]!, vx[i]!) * 180) / Math.PI;
    });
    const { spreadDeg } = statsOf(world).guns.leftArm!.gathers!;
    const wide = Math.max(...angles) - Math.min(...angles);
    expect(wide).toBeGreaterThan(spreadDeg * 0.7);
    expect(wide).toBeLessThanOrEqual(spreadDeg);
    expect(world.tally.moments.blunderbuss).toBe(1);
  });

  it('keeps them while the gun cannot fire', () => {
    const world = strangeRoom(PAIR);
    for (let k = 0; k < 5; k++) spawnBullet(world.enemyBullets, 370, 440 + k, 0, 0, 5);
    hold(world, { aimAt });
    world.player.weapon.guns.leftArm.reload = 20;
    hold(world, { aimAt, fire: true }, 10);
    expect(world.player.strange.intake.held).toHaveLength(5);
  });
});

describe('Relief', () => {
  const PAIR = { core: 'unison-frame', rightArm: 'opposite-number', back: 'exchange' };

  function relieved(): World {
    const world = strangeRoom({ ...PAIR, leftArm: 'autocannon' });
    hold(world, { aimAt }, 2);
    return world;
  }

  it('changes you over with your other mech, which is then where you were', () => {
    const world = relieved();
    const { player } = world;
    const from = { x: player.x, y: player.y };
    const there = { ...player.strange.doubles[0]! };
    expect(held(world)).toEqual(['relief']);
    hold(world, { aimAt, ability: true });
    expect(distance(player, there)).toBeLessThan(1);
    expect(distance(player.strange.doubles[0]!, from)).toBeLessThan(1);
    // It is there at once, with no way between for it to be seen on.
    expect(player.strange.doubles[0]!.prevX).toBe(player.strange.doubles[0]!.x);
    expect(world.tally.strange.exchanges).toBe(1);
    hold(world, { aimAt, ability: true });
    expect(world.tally.strange.exchanges).toBe(1);
  });

  it('has it take the next hit, on either of you, and only that one', () => {
    const world = relieved();
    world.invulnerable = false;
    const { player } = world;
    hold(world, { aimAt, ability: true });
    const shoot = (): void => {
      spawnBullet(world.enemyBullets, player.x + 30, player.y, Math.PI, 300, 5);
      hold(world, { aimAt }, 20);
    };
    hold(world, { aimAt }, 40);
    shoot();
    expect(world.tally.playerHits).toBe(0);
    expect(world.tally.moments.covered).toBe(1);
    hold(world, { aimAt }, 100);
    shoot();
    expect(world.tally.playerHits).toBe(1);
  });

  it('does not stand in for you for ever', () => {
    const world = relieved();
    hold(world, { aimAt, ability: true });
    expect(world.player.strange.cover.left).toBeGreaterThan(100);
    hold(world, { aimAt }, 200);
    expect(world.player.strange.cover.left).toBe(0);
  });

  it('keeps to its own place, with cover about', () => {
    const world = strangeRoom({ ...PAIR }, { cover: [{ x: 860, y: 420, w: 60, h: 60 }] });
    rebuildArena(world);
    hold(world, { aimAt }, 2);
    hold(world, { aimAt, ability: true });
    expect(world.tally.strange.exchanges).toBe(1);
    expect(world.player.x).toBeGreaterThan(780);
    expect(healthOf(dummy(world, 100, 100))).toBe(1000);
  });
});
