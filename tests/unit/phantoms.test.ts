import { describe, expect, it } from 'vitest';
import { tuningSpec } from '../../src/config/tuning';
import {
  addPhantom,
  bulletAfter,
  createBulletStore,
  isPhantom,
  PLAIN_BULLET,
  removeBullet,
  spawnBullet,
  stepBullets,
  type BulletStore,
} from '../../src/sim/bullets';
import { putPart, type Build, type SlotName } from '../../src/sim/build';
import { doubleVolley, phantomsOf, type PhantomSource } from '../../src/sim/phantoms';
import { Rng } from '../../src/sim/rng';
import { clearAllBullets } from '../../src/sim/room';
import { shieldPace } from '../../src/sim/shield';
import { statsOf, step, type World } from '../../src/sim/world';
import { openRoom, play, put } from './foes';
import { room } from './patternRun';
import { addTarget, fitted, rest, right } from './shootingRange';
import { makeWorld } from './worlds';

/** Exposure, and the phantoms it mixes into the enemies' fire. */

/** All six Veil-touched parts, with both arms. */
const ALL: Partial<Build> = {
  ...{ core: 'null-core', legs: 'slip-legs', head: 'second-sight', back: 'stillness' },
  ...{ leftArm: 'echo-carbine', rightArm: 'hollow-lance' },
};

/** A source that doubles every volley, turned by this many radians one way or the other. */
const always = (turn = 0.1): PhantomSource => ({ rng: new Rng(1), chance: 1, turn });

/** The indexes of the phantoms in a store, or of the real bullets. */
const those = (bullets: BulletStore, phantom: boolean): number[] =>
  [...Array(bullets.count).keys()].filter((i) => isPhantom(bullets, i) === phantom);

const fit = (world: World, parts: Partial<Build>): void => {
  for (const [slot, id] of Object.entries(parts)) {
    putPart(world.player.build, slot as SlotName, id);
  }
};

describe('exposure', () => {
  it("is what the build's parts add, working or offline", () => {
    expect(statsOf(fitted({})).exposure).toBe(0);
    expect(statsOf(fitted({ core: 'null-core' })).exposure).toBe(3);
    expect(statsOf(fitted({ leftArm: 'echo-carbine', rightArm: 'echo-carbine' })).exposure).toBe(2);
    const world = fitted(ALL);
    expect(statsOf(world).exposure).toBe(11);
    for (const slot of ['core', 'legs', 'leftArm', 'rightArm', 'head', 'back'] as const) {
      world.player.armour.offline[slot] = true;
    }
    expect(statsOf(world).exposure).toBe(11);
  });

  it('makes a phantom likelier with each point, up to the most there can be', () => {
    const world = makeWorld(1, 0);
    Object.assign(world.tuning.phantoms, { chancePerPoint: 0.1, mostChance: 0.45, turnDeg: 90 });
    expect(phantomsOf(world, 0)).toBeNull();
    expect(phantomsOf(world, 1)?.chance).toBeCloseTo(0.1);
    expect(phantomsOf(world, 4)?.chance).toBeCloseTo(0.4);
    expect(phantomsOf(world, 11)?.chance).toBeCloseTo(0.45);
    expect(phantomsOf(world, 1)?.turn).toBeCloseTo(Math.PI / 2);
    world.tuning.phantoms.chancePerPoint = 0;
    expect(phantomsOf(world, 11)).toBeNull();
  });

  it('has its rules in the debug panel', () => {
    const rules = ['chancePerPoint', 'mostChance', 'turnDeg'];
    expect(Object.keys(tuningSpec.phantoms)).toEqual(expect.arrayContaining(rules));
  });
});

describe('a phantom volley', () => {
  /** Three bullets fired from (500, 500), 20 px out, after one that was there already. */
  function volley() {
    const bullets = createBulletStore(16);
    spawnBullet(bullets, 100, 100, 0, 60, 4);
    for (const angle of [-0.3, 0, 0.3]) {
      const [x, y] = [500 + 20 * Math.cos(angle), 500 + 20 * Math.sin(angle)];
      const traits = { damage: 2, range: 300, pierce: 0, life: 90, homing: 0.01, burst: 'x' };
      spawnBullet(bullets, x, y, angle, 120, 5, { ...traits, burstOnHit: true });
    }
    return bullets;
  }

  it('is the volley turned about the shooter, to one side or the other', () => {
    const turns = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const bullets = volley();
      doubleVolley(bullets, 1, { x: 500, y: 500 }, room(), { ...always(0.1), rng: new Rng(seed) });
      expect(bullets.count).toBe(7);
      expect(those(bullets, true)).toEqual([4, 5, 6]);
      const turn = Math.atan2(bullets.vy[5]!, bullets.vx[5]!);
      expect(Math.abs(turn)).toBeCloseTo(0.1);
      turns.add(turn > 0 ? 'right' : 'left');
      for (const [k, angle] of [-0.3, 0, 0.3].entries()) {
        const i = 4 + k;
        expect(bullets.x[i]).toBeCloseTo(500 + 20 * Math.cos(angle + turn));
        expect(bullets.y[i]).toBeCloseTo(500 + 20 * Math.sin(angle + turn));
        expect(Math.hypot(bullets.vx[i]!, bullets.vy[i]!)).toBeCloseTo(2);
        // Everything that shapes how it flies and looks is the same. What it could do is not.
        for (const column of ['radius', 'range', 'life', 'homing'] as const) {
          expect(bullets[column][i], column).toBe(bullets[column][1 + k]);
        }
        expect([bullets.damage[i], bullets.burst[i]]).toEqual([0, -1]);
      }
    }
    expect(turns.size).toBe(2);
  });

  it('comes as often as its chance says, for one draw a volley', () => {
    const source = { rng: new Rng(4), chance: 0.3, turn: 0.1 };
    let doubled = 0;
    for (let n = 0; n < 4000; n++) {
      const bullets = createBulletStore(4);
      spawnBullet(bullets, 500, 500, 0, 60, 4);
      const twin = new Rng(0);
      twin.state = source.rng.state;
      twin.next();
      doubleVolley(bullets, 0, { x: 500, y: 500 }, room(), source);
      expect(source.rng.state).toBe(twin.state);
      doubled += bullets.count - 1;
    }
    expect(Math.abs(doubled / 4000 - 0.3)).toBeLessThan(0.03);
  });

  it('leaves out what lies still, and what would start in an outer wall', () => {
    const bullets = createBulletStore(8);
    spawnBullet(bullets, 500, 500, 0, 0, 4, { ...PLAIN_BULLET, life: 60 });
    doubleVolley(bullets, 0, { x: 500, y: 500 }, room(), always());
    expect(bullets.count).toBe(1);
    const { floor } = room();
    // Along the wall, one side of which is outside the room.
    spawnBullet(bullets, floor.x + 200, floor.y + 5, 0, 60, 4);
    let kept = 0;
    for (let seed = 1; seed <= 12; seed++) {
      bullets.count = 2;
      const source = { ...always(0.2), rng: new Rng(seed) };
      doubleVolley(bullets, 1, { x: floor.x + 100, y: floor.y + 5 }, room(), source);
      kept += bullets.count - 2;
      if (bullets.count === 3) expect(bullets.y[2]).toBeGreaterThan(floor.y + 5);
    }
    expect(kept).toBeGreaterThan(0);
    expect(kept).toBeLessThan(12);
  });

  it('gives way to real bullets in a full store, and is never what fills it', () => {
    const bullets = createBulletStore(6);
    for (let n = 0; n < 4; n++) spawnBullet(bullets, 500 + n, 500, 0, 60, 4);
    doubleVolley(bullets, 0, { x: 500, y: 500 }, room(), always());
    expect([those(bullets, false).length, those(bullets, true).length]).toEqual([4, 2]);
    expect(spawnBullet(bullets, 700, 500, 0, 60, 4)).toBe(true);
    // The new one is the last, which whoever fired it counts on.
    expect(bullets.x[bullets.count - 1]).toBe(700);
    expect(spawnBullet(bullets, 701, 500, 0, 60, 4)).toBe(true);
    expect([those(bullets, false).length, those(bullets, true).length]).toEqual([6, 0]);
    expect(spawnBullet(bullets, 702, 500, 0, 60, 4)).toBe(false);
    addPhantom(bullets, 0, 500, 500, 1, 0);
    expect(those(bullets, true)).toEqual([]);
  });
});

describe('a phantom in flight', () => {
  /** A quiet world with one phantom, and maybe the bullet it doubles, on the way to the mech from the right. */
  function coming(parts: Partial<Build> = {}, real = false): World {
    const world = fitted(parts);
    const { player, enemyBullets: bullets } = world;
    spawnBullet(bullets, player.x + 60, player.y, Math.PI, 240, 4);
    addPhantom(bullets, 0, player.x + 60, player.y, -4, 0);
    // Taking the real one out moves the phantom into its place.
    if (!real) removeBullet(bullets, 0);
    return world;
  }

  it('counts its age in steps from the one it is fired in, for the drawing', () => {
    const world = coming({}, true);
    expect([...world.enemyBullets.phantom.subarray(0, 2)]).toEqual([0, 1]);
    rest(world, 5);
    expect([...world.enemyBullets.phantom.subarray(0, 2)]).toEqual([0, 6]);
  });

  it('passes through you, where a real one hits', () => {
    const real = coming({}, true);
    rest(real, 30);
    expect(real.tally.playerHits).toBe(1);
    // The real one is spent, and the phantom flies on.
    expect(those(real.enemyBullets, true)).toHaveLength(1);
    expect(those(real.enemyBullets, false)).toHaveLength(0);
    const world = coming();
    rest(world, 30);
    expect(world.tally.playerHits).toBe(0);
    expect(world.enemyBullets.count).toBe(1);
    expect(world.enemyBullets.x[0]).toBeLessThan(world.player.x - 30);
  });

  it('is not hidden by a phantom before it: the real one behind still hits', () => {
    const world = coming({}, true);
    world.enemyBullets.x[0] += 2;
    rest(world, 30);
    expect(world.tally.playerHits).toBe(1);
  });

  it('is not stopped, counted or paid for by a shield', () => {
    const world = coming({ leftArm: 'bulwark-shield' });
    for (let n = 0; n < 30; n++) step(world, right(world, true));
    expect(shieldPace(world.player.weapon, statsOf(world).guns)).toBeLessThan(1);
    expect(world.tally).toMatchObject({ blocks: 0, shots: 0, playerHits: 0 });
    expect(world.player.weapon.heat.value).toBe(0);
    expect(world.enemyBullets.count).toBe(1);
  });

  it('is not cut or counted by a blade', () => {
    const world = coming({ leftArm: 'arc-blade' });
    for (let n = 0; n < 30; n++) step(world, right(world, true));
    expect(world.tally.sweeps).toBeGreaterThan(0);
    expect(world.tally.cuts).toBe(0);
    expect(world.enemyBullets.count).toBe(1);
  });

  it('is cleared by a pulse, a won fight and a new phase, like any other', () => {
    const pulsed = coming({ back: 'pulse' });
    step(pulsed, right(pulsed, false, { ability: true }));
    expect(pulsed.enemyBullets.count).toBe(0);
    // A won fight and a boss's new phase both clear the room this way.
    const cleared = coming({}, true);
    clearAllBullets(cleared);
    expect(cleared.enemyBullets.count).toBe(0);
  });

  it('flies through cover but not through the outer walls', () => {
    const cover = [{ x: 560, y: 460, w: 40, h: 80 }];
    const arena = room(cover);
    const bullets = createBulletStore(4);
    spawnBullet(bullets, 500, 500, 0, 600, 4);
    addPhantom(bullets, 0, 500, 500, 10, 0);
    for (let n = 0; n < 12; n++) stepBullets(bullets, arena);
    expect(those(bullets, true)).toEqual([0]);
    expect(bullets.x[0]).toBe(620);
    for (let n = 0; n < 200; n++) stepBullets(bullets, arena);
    expect(bullets.count).toBe(0);
  });

  it('ends by its range and life without bursting', () => {
    const bullets = createBulletStore(4);
    const traits = { ...PLAIN_BULLET, range: 50, burst: 'ring', burstOnHit: true };
    spawnBullet(bullets, 500, 500, 0, 600, 4, traits);
    addPhantom(bullets, 0, 500, 500, 10, 0);
    for (let n = 0; n < 7; n++) stepBullets(bullets, room());
    expect(bullets.count).toBe(0);
    // The real one's burst alone.
    expect(bullets.ends.count).toBe(1);
  });
});

describe('the enemies of an exposed build', () => {
  /** A room with a Husk that shoots at you, and a build with these parts. */
  function under(parts: Partial<Build>, chance = 1): World {
    const world = openRoom({ seed: 3 });
    fit(world, parts);
    Object.assign(world.tuning.phantoms, { chancePerPoint: chance, mostChance: 1 });
    put(world, 'husk', { x: 900, y: 450 });
    return world;
  }

  it('fire phantoms beside their bullets, and their volleys are counted once', () => {
    const plain = under({});
    const exposed = under({ head: 'second-sight' });
    const most = { real: 0, phantom: 0 };
    play(plain, 300);
    play(exposed, 300, () => {
      most.real = Math.max(most.real, those(exposed.enemyBullets, false).length);
      most.phantom = Math.max(most.phantom, those(exposed.enemyBullets, true).length);
    });
    expect(most.real).toBeGreaterThan(2);
    expect(most.phantom).toBeGreaterThan(2);
    expect(exposed.tally.enemyVolleys).toBe(plain.tally.enemyVolleys);
  });

  it('do everything else just as they would have', () => {
    // The head weighs, draws and heats nothing that matters to a mech standing still.
    const plain = under({});
    const exposed = under({ head: 'second-sight' }, 0.6);
    play(plain, 600, () => step(exposed, right(exposed, false)), right(plain, false));
    expect(exposed.rng.state).toBe(plain.rng.state);
    expect(exposed.phantomRng.state).not.toBe(plain.phantomRng.state);
    expect(exposed.enemies).toEqual(plain.enemies);
    const real = ({ enemyBullets: b }: World) =>
      those(b, false)
        .map((i) => [b.x[i], b.y[i]])
        .sort();
    expect(real(exposed)).toEqual(real(plain));
  });

  it("double a shell's ring and a volatile elite's, but not a shell", () => {
    const world = openRoom({ seed: 2 });
    fit(world, { head: 'second-sight' });
    Object.assign(world.tuning.phantoms, { chancePerPoint: 1, mostChance: 1 });
    put(world, 'mortar', { x: 900, y: 450 });
    let shells = 0;
    let phantoms = 0;
    play(world, 400, () => {
      shells = Math.max(shells, world.shells.length);
      phantoms = Math.max(phantoms, those(world.enemyBullets, true).length);
    });
    expect(shells).toBeGreaterThan(0);
    expect(phantoms).toBeGreaterThan(4);

    const last = openRoom({ seed: 2 });
    fit(last, { head: 'second-sight' });
    Object.assign(last.tuning.phantoms, { chancePerPoint: 1, mostChance: 1 });
    const elite = put(last, 'husk', { x: 900, y: 450 }, { trait: 'volatile', idle: 0 });
    elite.harm = 1e6;
    play(last, 1);
    const { count } = last.enemyBullets;
    expect(those(last.enemyBullets, true)).toHaveLength(count / 2);
  });

  it('never double your own bullets', () => {
    const world = fitted({ ...ALL });
    Object.assign(world.tuning.phantoms, { chancePerPoint: 1, mostChance: 1 });
    addTarget(world, 200, 1e6);
    for (let n = 0; n < 200; n++) step(world, right(world, true));
    expect(world.tally.shots).toBeGreaterThan(5);
    expect(world.playerBullets.phantom.every((age) => age === 0)).toBe(true);
  });
});

describe('where a bullet will be', () => {
  it('is straight on, for as long as it lasts', () => {
    const bullets = createBulletStore(4);
    const out = { x: 0, y: 0 };
    spawnBullet(bullets, 100, 100, 0, 120, 4);
    bulletAfter(bullets, 0, 30, out);
    expect(out).toEqual({ x: 160, y: 100 });
    spawnBullet(bullets, 100, 100, Math.PI / 2, 120, 4, { ...PLAIN_BULLET, range: 25 });
    bulletAfter(bullets, 1, 30, out);
    expect(out.y).toBeCloseTo(125);
    spawnBullet(bullets, 100, 100, 0, 120, 4, { ...PLAIN_BULLET, life: 10 });
    bulletAfter(bullets, 2, 30, out);
    expect(out.x).toBeCloseTo(120);
    // A mine stays where it lies, even one with a range.
    spawnBullet(bullets, 100, 100, 0, 0, 4, { ...PLAIN_BULLET, range: 50, life: 99 });
    bulletAfter(bullets, 3, 30, out);
    expect(out).toEqual({ x: 100, y: 100 });
  });

  it('is where it then is, with nothing in its way', () => {
    const bullets = createBulletStore(1);
    spawnBullet(bullets, 500, 500, 0.4, 200, 4);
    const out = { x: 0, y: 0 };
    bulletAfter(bullets, 0, 30, out);
    for (let n = 0; n < 30; n++) stepBullets(bullets, room());
    expect(bullets.x[0]).toBeCloseTo(out.x);
    expect(bullets.y[0]).toBeCloseTo(out.y);
  });
});
