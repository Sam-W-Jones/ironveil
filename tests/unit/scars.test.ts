import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { PALETTE_IDS, PALETTES } from '../../src/config/palettes';
import { tuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import sectors from '../../src/data/sectors.json' with { type: 'json' };
import { stepsIn } from '../../src/sim/time';
import { veilRimOf } from '../../src/models/skinShader';
import { createWorld, type World } from '../../src/sim/world';
import { visit } from '../../src/sim/run';
import { hashOf, ImpactWatch } from '../../src/stage/effects';
import { sectorLight } from '../../src/stage/sectorLight';
import { floorLook } from '../../src/stage/floorLook';
import { spaceOf } from '../../src/stage/fightStage';
import { NEVER } from '../../src/stage/scarBatch';
import { dimGain, HEAP, pieceFactor, Scars } from '../../src/stage/scars';
import { chipBurst } from '../../src/stage/scarWatch';
import { Vector3 } from 'three';

/** What stays on the floor (plan, Phase 9, task 4), as far as numbers go. How it looks is in tests/e2e/scars.spec.ts. */

const content = loadBuiltInContent();
const space = spaceOf(tuning.stage);
const look = tuning.scars;

function sandbox(): World {
  return createWorld({ seed: 1, tuning: structuredClone(tuning), content });
}

/** A scorch's slots that have started to fade, from the instance data. */
function fading(scars: Scars): number {
  const timing = scars.mesh.geometry.getAttribute('timing');
  let count = 0;
  for (let i = 0; i < timing.count; i++) {
    if (timing.getX(i) > 0 && timing.getY(i) < NEVER) count += 1;
  }
  return count;
}

describe('a hash of a place', () => {
  it('is the same for the same place and what it is for, and from 0 up to but not 1', () => {
    for (let i = 0; i < 200; i++) {
      const h = hashOf(i * 7.3, i * 3.1, i % 5);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(1);
      expect(hashOf(i * 7.3, i * 3.1, i % 5)).toBe(h);
    }
  });

  it('differs by place and by salt, and spreads over the whole range', () => {
    expect(hashOf(10, 20, 1)).not.toBe(hashOf(10, 20, 2));
    expect(hashOf(10, 20, 1)).not.toBe(hashOf(11, 20, 1));
    const spread = Array.from({ length: 400 }, (_, i) => hashOf(i * 5, 90, 1));
    const share = (low: number, high: number): number =>
      spread.filter((h) => h >= low && h < high).length / spread.length;
    for (let quarter = 0; quarter < 4; quarter++) {
      expect(share(quarter / 4, (quarter + 1) / 4)).toBeGreaterThan(0.15);
    }
  });
});

describe('the impacts a frame takes', () => {
  const impact = (x: number) => ({ x, y: 0, angle: 0, side: 'player' as const, age: 1 });

  it('are each given once, however many frames see them', () => {
    const watch = new ImpactWatch();
    const [a, b] = [impact(1), impact(2)];
    const taken: number[] = [];
    watch.look([a], (one) => taken.push(one.x));
    watch.look([a, b], (one) => taken.push(one.x));
    watch.look([a, b], (one) => taken.push(one.x));
    expect(taken).toEqual([1, 2]);
  });

  it('are given again after a reset, for a new world', () => {
    const watch = new ImpactWatch();
    const a = impact(1);
    let taken = 0;
    watch.look([a], () => (taken += 1));
    watch.reset();
    watch.look([a], () => (taken += 1));
    expect(taken).toBe(2);
  });
});

describe('the marks on the floor', () => {
  function laid(world = sandbox()): Scars {
    const scars = new Scars();
    scars.begin(world, space, 1 / 60);
    return scars;
  }

  it('never number more than the limit, and the oldest begin to fade as it is passed', () => {
    const scars = laid();
    const big = Math.round(look.most * (1 - look.chipShare));
    for (let i = 0; i < big; i++) scars.scorch(50 + i, 50, 20, 0.4);
    expect(scars.report().live).toBe(big);
    expect(fading(scars)).toBe(0);
    for (let i = 0; i < 10; i++) scars.scorch(900 + i, 90, 20, 0.4);
    expect(scars.report().live).toBe(big);
    // The ten oldest have been given a time to fade from.
    expect(fading(scars)).toBe(10);
  });

  it('stop darkening a spot that HEAP scorches already lie on, but still take their places', () => {
    const scars = new Scars();
    scars.begin(sandbox(), space, 0);
    for (let i = 0; i < 6; i++) scars.scorch(300 + i * 2, 300, 40, 0.4);
    scars.scorch(900, 300, 40, 0.4);
    scars.end();
    const shape = scars.mesh.geometry.getAttribute('shape');
    const strengths = Array.from({ length: 7 }, (_, i) => shape.getZ(i));
    expect(strengths.map((d) => d > 0)).toEqual([
      ...Array.from({ length: 6 }, (_, i) => i < HEAP),
      true,
    ]);
    expect(scars.report().live).toBe(7);
  });

  it('keep a share for pocks, so that a gun held on a wall cannot push the scorches out', () => {
    const scars = laid();
    scars.scorch(300, 300, 30, 0.4);
    scars.scorch(400, 300, 30, 0.4);
    for (let i = 0; i < 2000; i++) scars.pock(100 + (i % 80), 60 + Math.floor(i / 80));
    const { live, most } = scars.report();
    expect(live).toBeLessThanOrEqual(most);
    expect(live).toBe(2 + Math.round(look.most * look.chipShare));
    // None of what was pushed out was a scorch: the first two slots are still not fading.
    const timing = scars.mesh.geometry.getAttribute('timing');
    expect(timing.getY(0)).toBe(NEVER);
    expect(timing.getY(1)).toBe(NEVER);
  });

  it('stay while the room does, and go with it', () => {
    const world = sandbox();
    const scars = laid(world);
    scars.scorch(300, 300, 30, 0.4);
    scars.begin(world, space, 1 / 60);
    expect(scars.report().live).toBe(1);
    // Another room: the same world, its room laid out again, as a door does.
    const run = createWorld({ seed: 3, tuning: structuredClone(tuning), content, mode: 'run' });
    visit(run, 0, 'fight');
    scars.begin(run, space, 1 / 60);
    expect(scars.report().live).toBe(0);
  });

  it('are the same each time for the same fight', () => {
    const dump = (): number[] => {
      const scars = laid();
      scars.scorch(320, 240, 30, 0.4);
      scars.piece(350, 260, 9, '#d8a27c', true, 0.2);
      scars.pock(500, 200);
      const { mesh } = scars;
      return ['across', 'along', 'shape', 'tint'].flatMap((name) =>
        Array.from(mesh.geometry.getAttribute(name).array.slice(0, 40)),
      );
    };
    expect(dump()).toEqual(dump());
  });

  it('are turned, sized and shaped by where they are, not all alike', () => {
    const scars = laid();
    for (let i = 0; i < 16; i++) scars.scorch(100 + i * 37, 120 + i * 11, 30, 0.4);
    const shape = scars.mesh.geometry.getAttribute('shape');
    const variants = new Set(Array.from({ length: 16 }, (_, i) => shape.getW(i)));
    expect(variants.size).toBeGreaterThanOrEqual(3);
    const across = scars.mesh.geometry.getAttribute('across');
    const turns = new Set(Array.from({ length: 16 }, (_, i) => across.getX(i).toFixed(3)));
    expect(turns.size).toBeGreaterThan(8);
  });

  it('keep off the walls and cover when a piece is to lie there', () => {
    const world = sandbox();
    const scars = laid(world);
    const block = world.arena.cover[0]!;
    expect(scars.open(block.x + block.w / 2, block.y + block.h / 2, 4)).toBe(false);
    expect(scars.open(world.arena.floor.x + 1, world.arena.floor.y + 1, 4)).toBe(false);
    expect(scars.open(world.arena.floor.x + 400, world.arena.floor.y + 330, 4)).toBe(true);
  });
});

describe('the pieces of a machine', () => {
  const luminance = (c: Color): number => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

  it('are in its paint but dulled, and lighter than the floor by what the tuning says', () => {
    const tints = [...content.enemies.values()].map(({ model }) => model.tint);
    for (const tint of tints) {
      const [r, g, b] = pieceFactor(tint, look.plateDull, look.plateLift);
      // About the lift, never much over it however bright the paint.
      expect(luminance(new Color(r, g, b))).toBeCloseTo(look.plateLift, 0);
      expect(Math.max(r, g, b)).toBeLessThan(look.plateLift * 1.6);
      expect(Math.min(r, g, b)).toBeGreaterThan(1);
    }
  });

  it('are grey with none of the paint kept, and its own colour with all of it', () => {
    const [r, g, b] = pieceFactor('#d8a27c', 0, 1.3);
    expect(r).toBeCloseTo(1.3);
    expect(g).toBeCloseTo(1.3);
    expect(b).toBeCloseTo(1.3);
    const [pr, , pb] = pieceFactor('#d8a27c', 1, 1.3);
    expect(pr).toBeGreaterThan(pb);
  });
});

describe('what stays is never taken for what matters', () => {
  /** Relative luminance, from linear channels: what the floor's own test measures. */
  const lightOf = (colour: string): number => {
    const c = new Color(colour);
    return luminance(c);
  };
  const luminance = (c: Color): number => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  const cielab = (y: number): number =>
    y > 216 / 24389 ? 116 * Math.cbrt(y) - 16 : (y * 24389) / 27;
  const dimmestBullet = Math.min(
    ...PALETTE_IDS.flatMap((id) => [PALETTES[id].enemy, PALETTES[id].player]).map(lightOf),
  );

  /**
   * The darkest and the palest a mark makes the floor, as a share of the
   * floor under it. As many scorches as HEAP may lie on one spot, and a plate may
   * lie in a pool of light.
   */
  const darkestOf = (gain: number): number =>
    (1 - Math.min(0.85, look.bossDark * gain) * 1.1) ** HEAP;
  const palestOf = (gain: number): number => (1 + (look.plateLift - 1) * gain) * 1.6 * 1.1;

  it('lighten and darken the floor of every sector by no more than a set contrast', () => {
    for (const { place } of sectors) {
      const world = createWorld({ seed: 3, tuning: structuredClone(tuning), content, mode: 'run' });
      visit(
        world,
        sectors.findIndex((s) => s.place === place),
        'fight',
      );
      const { litColor, baseColor } = floorLook(world);
      const gain = dimGain(look, sectorLight(world).floor);
      const [darkest, palest] = [darkestOf(gain), palestOf(gain)];
      for (const colour of [litColor, baseColor]) {
        const floor = lightOf(colour);
        // In steps of CIE lightness, of which there are 100.
        expect(cielab(floor * palest) - cielab(floor), `${place} lightened`).toBeLessThan(12);
        expect(cielab(floor) - cielab(floor * darkest), `${place} darkened`).toBeLessThan(16);
      }
    }
  });

  it('are stronger on a dim floor and not at all on a bright one, by the tuning', () => {
    expect(dimGain(look, 1.1)).toBe(1);
    expect(dimGain(look, look.dimBelow)).toBe(1);
    expect(dimGain(look, 0)).toBeCloseTo(1 + look.dimGain, 9);
    const [yards, halls, deep] = sectors.map(({ light }) => dimGain(look, light.floor));
    expect([yards, halls]).toEqual([1, 1]);
    expect(deep).toBeGreaterThan(1.3);
  });

  it('keep the chips of a strike well under the dimmest bullet', () => {
    const burst = chipBurst(look, new Vector3(0, 1, 0));
    expect(burst.light).toBe(0);
    const chip = lightOf(burst.colour) * burst.strength;
    expect(chip / dimmestBullet).toBeLessThan(0.25);
  });

  it('lie within the pool of marks a room can have', () => {
    expect(look.most).toBeLessThanOrEqual(600);
    expect(stepsIn(look.fadeMs)).toBeGreaterThan(0);
    expect(look.ring).toBeLessThan(look.shellDark);
  });
});

describe('the edge light of a veiled part', () => {
  const rim = (key: number): number => veilRimOf(tuning.veil.rimLight, tuning.veil.rimBelow, key);

  it('is in the dark sector only: the other two, and the sandbox, look as they did', () => {
    const [yards, halls, deep] = sectors.map(({ light }) => rim(light.key));
    expect(yards).toBe(0);
    expect(halls).toBe(0);
    expect(deep).toBeGreaterThan(0);
    // The sandbox's own light, and the refit bay's, which asks for none.
    expect(rim(1)).toBe(0);
  });

  it('is never more than the tuning gives, and grows as the light goes down', () => {
    expect(rim(0)).toBe(tuning.veil.rimLight);
    expect(rim(0.1)).toBeGreaterThan(rim(0.3));
  });
});
