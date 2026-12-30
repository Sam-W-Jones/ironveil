import { describe, expect, it } from 'vitest';
import { loadBuiltInContent, parseContent } from '../../src/data/content';
import { PartDefSchema } from '../../src/data/schemas';
import { isOverheated } from '../../src/sim/heat';
import { NO_INPUT } from '../../src/sim/player';
import { chargeShares } from '../../src/sim/weapon';
import { statsOf, step, type World } from '../../src/sim/world';
import { openRoom } from './foes';
import { ModFiles } from './modFiles';
import { addPattern, fitOdd, strip } from './oddParts';
import { hold, rest, right } from './shootingRange';

/** The abilities an arm may have since Phase 12, each alone. */

/** A quiet room and a mech with one arm: an autocannon with these fields, firing a plain round five times a second. */
function range(fields: Record<string, unknown>, base = 'autocannon'): World {
  const world = openRoom({ you: { x: 600, y: 450 } });
  strip(world);
  fitOdd(world, 'leftArm', base, { fireRate: 5, heatPerShot: 0, ...fields }, { damage: 2 });
  return world;
}

const gun = (world: World) => world.player.weapon.guns.leftArm;

describe('an arm that kicks', () => {
  it('throws you back from each shot, over a few steps, and no farther', () => {
    const world = range({ kick: 20, fireRate: 0.5 });
    step(world, right(world, true));
    expect(world.player.x).toBe(600);
    step(world, right(world, false));
    expect(600 - world.player.x).toBeCloseTo(20 * world.tuning.shove.share, 1);
    rest(world, 40);
    expect(world.player.x).toBeCloseTo(580, 0);
    expect(world.player.kick).toEqual({ x: 0, y: 0 });
  });

  it('throws you forward below 0, and never through a wall', () => {
    const world = range({ kick: -30, fireRate: 0.5 });
    step(world, right(world, true));
    rest(world, 40);
    expect(world.player.x).toBeCloseTo(630, 0);
    const back = range({ kick: 200, fireRate: 0.5 });
    back.player.x = 60;
    step(back, right(back, true));
    rest(back, 60);
    expect(back.player.x).toBeCloseTo(24 + back.tuning.player.bodyRadius, 3);
  });

  it('kicks by its charge, and not at all offline', () => {
    const lance = range({ kick: 40 }, 'charge-lance');
    const { fullMs } = statsOf(lance).guns.leftArm!.charge!;
    hold(lance, Math.ceil((fullMs * 60) / 1000 / 2));
    const share = chargeShares(lance.player.weapon, statsOf(lance).guns).leftArm;
    step(lance, right(lance, false));
    rest(lance, 60);
    expect(600 - lance.player.x).toBeCloseTo(40 * share, 0);
    const broken = range({ kick: 40 });
    broken.player.armour.offline.leftArm = true;
    hold(broken, 60);
    expect(broken.tally.shots).toBeGreaterThan(0);
    expect(broken.player.x).toBe(600);
  });
});

describe('an arm that fires something else every so often', () => {
  it('counts its shots, whether or not the trigger was let go between them', () => {
    const world = range({ every: { shots: 3, patternId: 'odd-shell' } });
    addPattern(world, 'odd-shell', { damage: 9 });
    const damages: number[] = [];
    for (let k = 0; k < 6; k++) {
      const before = world.tally.shots;
      while (world.tally.shots === before) hold(world, 1);
      damages.push(world.playerBullets.damage[world.playerBullets.count - 1]!);
      rest(world, 7);
    }
    expect(damages).toEqual([2, 2, 9, 2, 2, 9]);
  });

  it('must name a pattern that is there, and that it could fire itself', () => {
    const files = new ModFiles();
    const lance = files.parts.find(({ id }) => id === 'charge-lance')!;
    lance.every = { shots: 3, patternId: 'nothing' };
    expect(() => parseContent(files.all())).toThrow(/unknown pattern "nothing"/);
    lance.every = { shots: 3, patternId: 'siege-mortar' };
    expect(() => parseContent(files.all())).toThrow(/lobs shells/);
  });
});

describe('an arm that ramps up', () => {
  const ramp = { upMs: 1000, downMs: 500, rate: 3, walkShare: 0.5 };

  it('fires faster the longer it is held, and slower again once it is let go', () => {
    const world = range({ ramp });
    hold(world, 60);
    expect(gun(world).ramp).toBeCloseTo(1, 9);
    const before = world.tally.shots;
    // Three times its five a second.
    hold(world, 60);
    expect(world.tally.shots - before).toBe(15);
    rest(world, 15);
    expect(gun(world).ramp).toBeCloseTo(0.5, 9);
    rest(world, 16);
    expect(gun(world).ramp).toBe(0);
  });

  it('slows your walk by as much as it has climbed, but not your dash', () => {
    const walked = (held: number): number => {
      const world = range({ ramp });
      hold(world, held);
      const { x } = world.player;
      step(world, right(world, true, { moveX: 1 }));
      return world.player.x - x;
    };
    const full = walked(0);
    expect(walked(60) / full).toBeCloseTo(0.5, 1);
    expect(walked(30) / full).toBeCloseTo(0.75, 1);
  });

  it('is lost to an overheat', () => {
    const world = range({ ramp, heatPerShot: 30 });
    while (!isOverheated(world.player.weapon.heat)) hold(world, 1);
    const at = gun(world).ramp;
    hold(world, 5);
    expect(gun(world).ramp).toBeLessThan(at);
  });
});

describe('an arm that goes by your dash', () => {
  const dash = (world: World, fire = false) =>
    step(world, right(world, fire, { dash: true, moveY: 1 }));

  it('fires as one begins, trigger or none, ready or not', () => {
    const world = range({ onDash: 'fire', fireRate: 0.5 });
    dash(world);
    expect(world.tally.shots).toBe(1);
    rest(world, 60);
    expect(world.tally.shots).toBe(1);
    // Its next shot was still a second off.
    dash(world);
    expect(world.tally.shots).toBe(2);
  });

  it('holds its fire while an overheat locks it', () => {
    const world = range({ onDash: 'fire', heatPerShot: 1000 });
    hold(world, 1);
    expect(isOverheated(world.player.weapon.heat)).toBe(true);
    const { shots } = world.tally;
    dash(world);
    expect(world.tally.shots).toBe(shots);
  });

  it('fills a charge held during one, and not one that is not held', () => {
    const lance = range({ onDash: 'charge' }, 'charge-lance');
    const share = (world: World) => chargeShares(world.player.weapon, statsOf(world).guns).leftArm;
    dash(lance);
    expect(share(lance)).toBe(0);
    expect(lance.tally.shots).toBe(0);
    // Pressed while it lasts, it is as good as held.
    step(lance, right(lance, true));
    expect(share(lance)).toBe(1);
    const { fullDamage } = statsOf(lance).guns.leftArm!.charge!;
    step(lance, right(lance, false));
    expect(lance.playerBullets.damage[0]).toBe(fullDamage);
    // Off again, it charges as ever.
    rest(lance, 90);
    step(lance, right(lance, true));
    expect(share(lance)).toBeLessThan(0.2);
  });
});

describe('an arm that cannot be', () => {
  const { parts } = loadBuiltInContent();
  const ramp = { upMs: 1000, downMs: 500, rate: 3, walkShare: 0.5 };
  it.each([
    ['a shield that kicks', 'bulwark-shield', { kick: 5 }, /shield never fires/],
    ['a shield that ramps', 'bulwark-shield', { ramp }, /shield never fires/],
    ['a blade with another pattern', 'arc-blade', { every: { shots: 2, patternId: 'x' } }, /gun/],
    ['a charge that ramps', 'charge-lance', { ramp }, /no ramp/],
    ['a charge fired by a dash', 'charge-lance', { onDash: 'fire' }, /'charge' for an arm/],
    ['a dash that fills no charge', 'autocannon', { onDash: 'charge' }, /'charge' for an arm/],
  ])('refuses %s', (_, base, fields, why) => {
    expect(() => PartDefSchema.parse({ ...parts.get(base)!, ...fields })).toThrow(why);
  });
});

it('leaves an arm with none of them as it was', () => {
  const world = range({});
  hold(world, 60);
  const { kick } = world.player;
  expect([gun(world).ramp, gun(world).shots, kick.x, kick.y]).toEqual([0, 0, 0, 0]);
  step(world, { ...NO_INPUT, dash: true, moveX: 1 });
  expect(world.tally.shots).toBe(5);
});
