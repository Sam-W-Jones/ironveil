import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { fitPart, putPart } from '../../src/sim/build';
import { createBulletStore, spawnBullet, stepBullets } from '../../src/sim/bullets';
import { createEnemy, takePlayerFire, type Enemy } from '../../src/sim/enemies';
import type { Beam } from '../../src/sim/gear';
import { isOverheated, type HeatSettings } from '../../src/sim/heat';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { Rng } from '../../src/sim/rng';
import {
  createWeapon,
  pullTriggers,
  readyShare,
  type GunSettings,
  type Weapon,
} from '../../src/sim/weapon';
import { statsOf, step, type World } from '../../src/sim/world';
import { degrees, expectAngles, headings, room } from './patternRun';
import { makeWorld } from './worlds';
import { onArms } from './onArms';
import { addTarget } from './shootingRange';

/** A quiet room with this arm in the left slot. */
function armed(id: string): World {
  const world = makeWorld(1, 0);
  expect(fitPart(world.player.build, 'leftArm', id, world.content)).toBe(true);
  return world;
}

/** The input for aiming 300 px straight right, with the trigger held or not. */
const aimRight = (world: World, fire: boolean): PlayerInput => ({
  ...NO_INPUT,
  aimAt: { x: world.player.x + 300, y: world.player.y },
  fire,
});

describe('the scattergun', () => {
  it('fires eight pellets evenly across 30°, centred on the aim', () => {
    const world = armed('scattergun');
    step(world, aimRight(world, true));
    const shots = world.playerBullets;
    // The left arm sits `spread` above the centre and aims for the aim point.
    const centre = degrees(Math.atan2(world.tuning.arms.spread, 300));
    const expected = Array.from({ length: 8 }, (_, k) => -15 + (k * 30) / 7).map(
      (d) => (centre + d + 360) % 360,
    );
    expectAngles(headings(shots), expected);
    for (let i = 0; i < shots.count; i++) {
      expect([shots.damage[i], shots.range[i], shots.pierce[i]]).toEqual([1, 360, 0]);
    }
  });
});

describe('the beam cutter', () => {
  it('fades out 220 px from the end of its barrel', () => {
    const world = armed('beam-cutter');
    step(world, aimRight(world, true));
    const shots = world.playerBullets;
    expect(shots.count).toBe(1);
    const [startX, startY] = [shots.x[0], shots.y[0]];
    let flown = 0;
    while (shots.count > 0) {
      flown = Math.hypot(shots.x[0] - startX, shots.y[0] - startY);
      step(world, aimRight(world, false));
    }
    expect(flown).toBeCloseTo(220, 9);
  });

  const settings = { ...tuning.enemies, warmupMs: 0 };
  const husk = loadHusk();
  /** Husks at these x, all at y 100, active at once. */
  const husksAt = (...xs: number[]): Enemy[] =>
    xs.map((x, id) => createEnemy(id, husk, { x, y: 100 }, 0, new Rng(1)));

  /** Fires one bullet right along y 100 from x 150, and runs it for `steps` steps. */
  function shoot(enemies: Enemy[], pierce: number, speed: number, steps: number) {
    const bullets = createBulletStore(4);
    spawnBullet(bullets, 150, 100, 0, speed, 2.5, { damage: 1, range: Infinity, pierce });
    let hits = 0;
    for (let k = 0; k < steps; k++) {
      stepBullets(bullets, room());
      hits += takePlayerFire(enemies, bullets, settings).hits;
    }
    return { bullets, hits };
  }

  it('passes through three enemies and is stopped by the fourth, hitting each once', () => {
    const enemies = husksAt(200, 260, 320, 380, 440);
    const { bullets, hits } = shoot(enemies, 3, 600, 40);
    expect(enemies.map((e) => e.harm)).toEqual([1, 1, 1, 1, 0]);
    expect(hits).toBe(4);
    expect(bullets.count).toBe(0);
  });

  it('hits each of two enemies on the same spot once, however long it takes to pass', () => {
    // 1 px a step: the bullet is inside both for about 30 steps.
    const enemies = husksAt(300, 300);
    const { bullets } = shoot(enemies, 3, 60, 200);
    expect(enemies.map((e) => e.harm)).toEqual([1, 1]);
    expect(bullets.count).toBe(1);
    expect([bullets.hits[0], bullets.pierce[0]]).toEqual([2, 1]);
  });

  it('without pierces, hits only the oldest of the enemies it meets', () => {
    const enemies = husksAt(300, 300);
    const { bullets } = shoot(enemies, 0, 600, 40);
    expect(enemies.map((e) => e.harm)).toEqual([1, 0]);
    expect(bullets.count).toBe(0);
  });
});

describe('a press', () => {
  const rifle: GunSettings = {
    patternId: 'rail-beam',
    fireRate: 1,
    heatPerShot: 20,
    barrelLength: 34,
    single: false,
    ready: { aheadMs: 100 },
  };
  const heat: HeatSettings = {
    capacity: 100,
    coolRate: 30,
    coolDelayMs: 400,
    lockoutMs: 1500,
    floor: 0,
  };
  /** One step with the trigger held or not. Returns whether the left arm fired. */
  const pull = (weapon: Weapon, held: boolean, pressMs = 0, gun = rifle): boolean =>
    pullTriggers(weapon, held, onArms(gun), heat, undefined, undefined, 1, {
      pressMs,
      pressShare: 0,
    }).leftArm;

  it('is the shot: it fires in that step, for all its heat, and letting go fires nothing', () => {
    const weapon = createWeapon();
    expect(pull(weapon, true)).toBe(true);
    expect(weapon.heat.value).toBe(20);
    for (let k = 0; k < 90; k++) expect(pull(weapon, false)).toBe(false);
  });

  it('held, fires again and again at its own beat, and no faster tapped', () => {
    for (const held of [() => true, (k: number) => k % 2 === 0, (k: number) => k % 7 < 3]) {
      const weapon = createWeapon();
      let shots = 0;
      for (let k = 0; k < 300; k++) {
        weapon.heat.value = 0;
        if (pull(weapon, held(k))) shots += 1;
      }
      // One a second, in five seconds. A tap may find it ready a step or two late.
      expect(shots).toBe(5);
    }
  });

  it('a moment too soon is kept and fires once it is ready, but only the once', () => {
    const weapon = createWeapon();
    pull(weapon, true);
    for (let k = 0; k < 52; k++) pull(weapon, false);
    // Eight steps before it is ready: 130 ms.
    expect(pull(weapon, true, 160)).toBe(false);
    const fired = Array.from({ length: 80 }, () => pull(weapon, false, 160));
    expect(fired.filter(Boolean)).toHaveLength(1);
    expect(fired.indexOf(true)).toBeLessThan(8);
  });

  it('far too soon is not kept, nor is one while an overheat locks the arms', () => {
    const weapon = createWeapon();
    pull(weapon, true);
    for (let k = 0; k < 20; k++) pull(weapon, false);
    pull(weapon, true, 160);
    for (let k = 0; k < 80; k++) expect(pull(weapon, false, 160)).toBe(false);
    const hot = createWeapon();
    hot.heat.value = 90;
    expect(pull(hot, true)).toBe(true);
    expect(isOverheated(hot.heat)).toBe(true);
    pull(hot, false);
    pull(hot, true, 160);
    for (let k = 0; k < 200; k++) expect(pull(hot, false, 160)).toBe(false);
  });

  it('a held trigger let go just before an arm is ready does not fire it', () => {
    const weapon = createWeapon();
    for (let k = 0; k < 56; k++) pull(weapon, true, 160);
    for (let k = 0; k < 30; k++) expect(pull(weapon, false, 160)).toBe(false);
  });

  it('shows how far a slow arm is back to ready, and says nothing of any other', () => {
    const weapon = createWeapon();
    expect(readyShare(weapon.guns.leftArm, rifle)).toBe(1);
    pull(weapon, true);
    expect(readyShare(weapon.guns.leftArm, rifle)).toBeLessThan(0.05);
    for (let k = 0; k < 30; k++) pull(weapon, false);
    expect(readyShare(weapon.guns.leftArm, rifle)).toBeCloseTo(0.5, 1);
    expect(readyShare(weapon.guns.leftArm, { ...rifle, ready: undefined })).toBeNull();
  });
});

describe('the rail rifle', () => {
  const rail = (): World => {
    const world = armed('charge-lance');
    world.arena = { ...world.arena, cover: [] };
    putPart(world.player.build, 'rightArm', null);
    return world;
  };
  const beam = (world: World): Beam => {
    expect(world.field.beams).toHaveLength(1);
    return world.field.beams[0]!;
  };

  it('goes through everything in its line in the step you press, hardest on the first', () => {
    const world = rail();
    const line = [120, 200, 280, 360].map((far) => addTarget(world, far, 1e6));
    const aside = addTarget(world, 200, 1e6, 120);
    step(world, aimRight(world, true));
    expect(line.map(({ harm }) => harm)).toEqual([8, 4.8, 4.8, 4.8]);
    expect(aside.harm).toBe(0);
    expect(world.playerBullets.count).toBe(0);
    for (let k = 0; k < 30; k++) step(world, aimRight(world, false));
    expect(line.map(({ harm }) => harm)).toEqual([8, 4.8, 4.8, 4.8]);
    // Its heat load of 6 is the floor, and the shot adds 17.
    expect(statsOf(world).heat.floor).toBe(6);
  });

  it('reaches the first wall or cover, and hurts nothing behind that', () => {
    const world = rail();
    const { player } = world;
    step(world, aimRight(world, true));
    const { x, w } = world.arena.floor;
    expect(beam(world).x + beam(world).length).toBeCloseTo(x + w, -1);
    const shut = rail();
    shut.arena = { ...shut.arena, cover: [{ x: player.x + 150, y: player.y - 60, w: 40, h: 120 }] };
    const behind = addTarget(shut, 300, 1e6);
    step(shut, aimRight(shut, true));
    expect(beam(shut).x + beam(shut).length).toBeCloseTo(player.x + 150, -1);
    expect(behind.harm).toBe(0);
  });

  it('stands for its time where the mech holds it, turns a little way with the aim, and leaves a trace that does nothing', () => {
    const world = rail();
    // One a little above the line it is fired along, and one straight up.
    const late = addTarget(world, 300, 1e6, -40);
    const far = addTarget(world, 0, 1e6, -180);
    step(world, aimRight(world, true));
    const { steps, fade, angle } = beam(world);
    expect([steps, fade]).toEqual([12, 22]);
    expect([late.harm, far.harm]).toEqual([0, 0]);
    const up = { ...NO_INPUT, aimAt: { x: world.player.x, y: world.player.y - 300 } };
    for (let k = 0; k < 6; k++) step(world, up);
    // It gives with the aim, and no more: whipped round, it is not a blade.
    expect(degrees(beam(world).angle - angle)).toBeCloseTo(-world.tuning.arms.beamTurnDeg, 6);
    expect(Math.hypot(beam(world).x - world.player.x, beam(world).y - world.player.y)).toBeCloseTo(
      world.tuning.arms.spread,
      6,
    );
    expect([late.harm, far.harm]).toEqual([8, 0]);
    for (let k = 0; k < 8; k++) step(world, up);
    const through = addTarget(world, 120, 1e6, -10);
    const at = beam(world).x;
    for (let k = 0; k < 16; k++) step(world, { ...up, moveX: 1 });
    expect(beam(world).x).toBe(at);
    expect(through.harm).toBe(0);
    for (let k = 0; k < 10; k++) step(world, up);
    expect(world.field.beams).toHaveLength(0);
  });

  it('is stopped by a plate, for the one who bears it, and breaks a crate it ends at', () => {
    const world = rail();
    const plated = addTarget(world, 200, 1e6);
    Object.assign(plated.def, { plate: { arcDeg: 120 } });
    plated.facing = Math.PI;
    const behind = addTarget(world, 300, 1e6);
    step(world, aimRight(world, true));
    expect([plated.harm, behind.harm]).toEqual([0, 4.8]);
    expect(world.tally.plateHits).toBe(1);
  });

  it('strikes what stands against its barrel', () => {
    const world = rail();
    const close = addTarget(world, 22, 1e6);
    step(world, aimRight(world, true));
    expect(close.harm).toBe(8);
  });

  it('throws the mech back a little', () => {
    const world = rail();
    const from = world.player.x;
    step(world, aimRight(world, true));
    for (let k = 0; k < 40; k++) step(world, aimRight(world, false));
    expect(from - world.player.x).toBeCloseTo(9, 0);
  });

  it('is heard coming ready, a moment before each shot after the first', () => {
    const world = rail();
    const ready = (): number => world.tally.armsReady.leftArm;
    for (let k = 0; k < 40; k++) step(world, aimRight(world, true));
    expect(ready()).toBe(0);
    for (let k = 0; k < 12; k++) step(world, aimRight(world, true));
    expect([ready(), world.tally.shots]).toEqual([1, 1]);
    for (let k = 0; k < 10; k++) step(world, aimRight(world, true));
    expect([ready(), world.tally.shots]).toEqual([1, 2]);
  });
});

function loadHusk() {
  return makeWorld(1, 0).content.enemies.get('husk')!;
}
