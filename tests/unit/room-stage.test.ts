import type { Group } from 'three';
import { describe, expect, it } from 'vitest';
import { tuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { NO_INPUT } from '../../src/sim/player';
import { dropPart, placeOffer } from '../../src/sim/salvage';
import { stepsIn } from '../../src/sim/time';
import { createWorld, step } from '../../src/sim/world';
import { nearness } from '../../src/stage/doorActors';
import type { FightMarks } from '../../src/stage/fightMarks';
import type { MarkLook } from '../../src/stage/marks';
import { drawColumn, drawRing, ringLooks, type Tier } from '../../src/stage/salvageRings';
import { spaceOf } from '../../src/stage/fightStage';
import { show } from './stages';
import { makeWorld } from './worlds';

/** Phase 7's room and mech: the door's strip, the mech's lights and fall, and the salvage rings and throw. */

describe('a locked door', () => {
  const doorway = { x: 100, y: 0, w: 60, h: 20 };

  it('is brightest within the near distance and dimmest past the far one, easing between', () => {
    const at = (x: number, y: number) => nearness({ x, y }, doorway, 60, 300);
    expect(at(130, 10)).toBe(1);
    expect(at(130, 70)).toBe(1);
    expect(at(130, 400)).toBe(0);
    let last = 1;
    for (let y = 60; y <= 320; y += 20) {
      const now = at(130, 20 + y);
      expect(now).toBeLessThanOrEqual(last);
      last = now;
    }
    expect(at(130, 20 + 180)).toBeGreaterThan(0);
    expect(at(130, 20 + 180)).toBeLessThan(1);
  });

  it('measures from the edge of the doorway, not its middle', () => {
    expect(nearness({ x: 90, y: 10 }, doorway, 20, 100)).toBe(1);
    expect(nearness({ x: 400, y: 10 }, doorway, 20, 100)).toBe(0);
  });
});

/** The floor marks a ring draws, noted instead of drawn. */
function ringsOf(tier: Tier, time = 0) {
  const world = makeWorld(1, 0);
  const { salvage } = world.tuning;
  const rings: number[] = [];
  const arcs: { angle: number; half: number; radius: number; share?: number }[] = [];
  const columns: number[] = [];
  const marks = {
    onFloor: (_x: number, _y: number, radius: number) => rings.push(radius),
    floorArc: (
      _x: number,
      _y: number,
      angle: number,
      half: number,
      radius: number,
      _l: MarkLook,
      share?: number,
    ) => arcs.push({ angle, half, radius, share }),
    jet: (_a: unknown, _b: unknown, length: number) => columns.push(length),
  } as unknown as FightMarks;
  const looks = ringLooks()(salvage.color, 0.07);
  const where = { x: 100, y: 100 };
  drawRing(marks, tier, where, 20, looks, 1, 0, time, salvage);
  drawColumn(marks, tier, spaceOf(world.tuning.stage), where, 20, looks, 1, salvage);
  return { rings, arcs, columns, salvage };
}

describe('the ring round a part on the floor', () => {
  it('is one line for civil and two for military', () => {
    expect(ringsOf('civil').rings).toEqual([20]);
    const military = ringsOf('military');
    expect(military.rings).toHaveLength(2);
    expect(military.rings[1]).toBeCloseTo(20 * military.salvage.innerRing);
  });

  it('is broken for prototype, with gaps that add up', () => {
    const { rings, arcs, salvage } = ringsOf('prototype');
    expect(rings).toEqual([]);
    expect(arcs).toHaveLength(3);
    const covered = arcs.reduce((sum, arc) => sum + arc.half * 2, 0);
    expect(covered + 3 * salvage.gap).toBeCloseTo(Math.PI * 2);
    expect(new Set(arcs.map((arc) => arc.radius))).toEqual(new Set([20]));
  });

  it('wavers for Veil-touched: pieces of different radii, which change with time', () => {
    const early = ringsOf('veil', 0).arcs.map((arc) => arc.radius);
    const later = ringsOf('veil', 0.5).arcs.map((arc) => arc.radius);
    expect(early.length).toBeGreaterThan(6);
    expect(new Set(early).size).toBeGreaterThan(3);
    expect(later).not.toEqual(early);
  });

  it('has a faint column over prototype and Veil-touched parts only', () => {
    for (const tier of ['civil', 'military'] as const) expect(ringsOf(tier).columns).toEqual([]);
    for (const tier of ['prototype', 'veil'] as const)
      expect(ringsOf(tier).columns).toHaveLength(1);
  });
});

/** The y of a part's model, at its place on the stage. */
const heightOf = (root: Group): number => root.children[0]!.position.y;

describe('a part thrown from a wreck', () => {
  it('flies for the throw time and lands in its place, but only when it comes while you watch', () => {
    const world = makeWorld(1, 0);
    const there = dropPart(
      world.floor,
      'scattergun',
      { x: 300, y: 300 },
      false,
      world.tuning.salvage,
    );
    const stage = show(world);
    stage.draw(1);
    const rest = heightOf(stage.salvage.root);
    stage.draw(1);
    expect(heightOf(stage.salvage.root)).toBe(rest);
    // One that arrives later is in the air first, and then at rest where the first was.
    const next = dropPart(
      world.floor,
      'scattergun',
      { x: 300, y: 300 },
      false,
      world.tuning.salvage,
    );
    expect(next.id).not.toBe(there.id);
    stage.draw(1);
    const [first, model] = stage.salvage.root.children as [Group, Group];
    const peak: number[] = [];
    const flight = stepsIn(world.tuning.salvage.throwMs);
    for (let i = 0; i < flight + 2; i++) {
      world.tick = world.tick + 1;
      stage.draw(1);
      peak.push(model.position.y);
      // It lies where its enemy stood, so it only hops: from anywhere else, it would fly into the wreck.
      expect(model.position.x).toBeCloseTo(first.position.x, 3);
    }
    expect(Math.max(...peak)).toBeGreaterThan(model.position.y + 10);
    const lands = stage.salvage.root.children[0] as Group;
    expect(model.position.y).toBeCloseTo(lands.position.y, 3);
    expect(model.position.x).toBeCloseTo(lands.position.x, 3);
  });

  it('does not fly for a part that was on the floor when you came in, or for an offer', () => {
    const world = makeWorld(2, 0);
    dropPart(world.floor, 'scattergun', { x: 300, y: 300 }, false, world.tuning.salvage);
    placeOffer(world.floor, 'scanner', { x: 400, y: 300 });
    const stage = show(world);
    stage.draw(1);
    const first = stage.salvage.root.children.map((it) => it.position.clone());
    // A part in flight is thrown from a way off, so where it stands would change: these stay put.
    world.tick += 3;
    stage.draw(1);
    stage.salvage.root.children.forEach((it, i) => {
      expect(it.position.x).toBeCloseTo(first[i]!.x, 3);
      expect(it.position.z).toBeCloseTo(first[i]!.z, 3);
    });
  });
});

describe('a part on the floor', () => {
  it('stays where it lies when the quality changes', () => {
    const world = makeWorld(1, 0);
    const stage = show(world);
    stage.draw();
    dropPart(world.floor, 'scattergun', { x: 300, y: 300 }, false, world.tuning.salvage);
    const flight = stepsIn(world.tuning.salvage.throwMs) + 2;
    for (let i = 0; i < flight; i++) {
      world.tick += 1;
      stage.draw();
    }
    const now = () => stage.salvage.root.children.map((it) => it.position.toArray());
    const lying = now();
    stage.draw(1, world, true);
    expect(now()).toEqual(lying);
  });
});

describe('your mech coming apart', () => {
  const fall = (steps: number) => {
    const world = makeWorld(1, 0);
    world.player.build.back = 'pulse';
    const stage = show(world);
    stage.play(20);
    return { world, stage, steps, total: stepsIn(world.tuning.armour.resetDelayMs) };
  };
  const bits = (stage: ReturnType<typeof show>) => stage.mech.root.children.slice(1) as Group[];

  it('throws its arms and back part off, and they fall and lie', () => {
    const { world, stage, total } = fall(0);
    expect(bits(stage)).toEqual([]);
    const heights: number[] = [];
    for (let n = 0; n < total; n++) {
      world.player.armour.downFor = n;
      stage.draw(0);
      if (n === 0) expect(bits(stage).length).toBeGreaterThanOrEqual(2);
      heights.push(bits(stage)[0]!.position.y);
    }
    expect(Math.max(...heights)).toBeGreaterThan(heights[0]!);
    expect(heights[total - 1]).toBeLessThan(12);
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(0);
  });

  it('lets them land after the run has ended, and never holds them shaking in the air', () => {
    for (let place = 0; place < 12; place++) {
      const own = structuredClone(tuning);
      const content = loadBuiltInContent();
      const world = createWorld({ seed: 3, tuning: own, content, mode: 'run' });
      world.player.x = world.player.prevX = 200 + place * 40;
      const stage = show(world);
      stage.play(5);
      world.player.armour.downFor = 0;
      stage.play(stepsIn(own.armour.resetDelayMs));
      expect(world.run!.ended).toBe('lost');
      const from = bits(stage).map((it) => it.position.clone());
      expect(from.length).toBeGreaterThan(0);
      // Until the summary comes up, each goes on the way it was going, and comes to rest.
      let last = from.map(() => 0);
      for (let i = 0; i < stepsIn(own.runHud.summaryMs); i++) {
        step(world, NO_INPUT);
        for (const alpha of [0.2, 0.6, 1]) {
          stage.draw(alpha);
          const gone = bits(stage).map(({ position: { x, z } }, k) =>
            Math.hypot(x - from[k]!.x, z - from[k]!.z),
          );
          gone.forEach((far, k) => expect(far).toBeGreaterThanOrEqual(last[k]! - 1e-6));
          last = gone;
        }
      }
      const rest = bits(stage).map((it) => it.position.y);
      stage.draw(0);
      bits(stage).forEach((it, k) => expect(it.position.y).toBeCloseTo(rest[k]!, 3));
      expect(Math.max(...rest)).toBeLessThan(12);
    }
  });

  it('stays apart when the quality changes', () => {
    const { world, stage } = fall(0);
    for (let n = 0; n <= 25; n++) {
      world.player.armour.downFor = n;
      stage.draw();
    }
    const where = bits(stage).map((it) => it.position.toArray());
    expect(where.length).toBeGreaterThan(0);
    stage.draw(1, world, true);
    const after = bits(stage).map((it) => it.position.toArray());
    expect(after).toHaveLength(where.length);
    // Its pose is not quite the one it fell in, so nor are they, quite.
    after.forEach((at, i) => {
      at.forEach((n, axis) => expect(Math.abs(n - where[i]![axis]!)).toBeLessThan(6));
    });
  });

  it('works only from the steps since it went down, so drawing again changes nothing', () => {
    const { world, stage } = fall(0);
    world.player.armour.downFor = 0;
    stage.draw(0);
    world.player.armour.downFor = 25;
    stage.draw(0.5);
    const where = bits(stage).map((it) => it.position.toArray());
    stage.draw(0.5);
    expect(bits(stage).map((it) => it.position.toArray())).toEqual(where);
  });

  it('puts its lights out, and is gone as the run ends', () => {
    const { world, stage, total } = fall(0);
    world.player.armour.downFor = 0;
    stage.draw(0);
    expect(stage.mech.report().visible).toBe(true);
    world.player.armour.downFor = Math.ceil(total * world.tuning.breakup.lightsOut);
    stage.draw(0);
    // The start build has no right arm or back part, so four slots and the head.
    expect(stage.mech.report().dark).toHaveLength(5);
    world.player.armour.downFor = total;
    stage.draw(0);
    expect(stage.mech.report().visible).toBe(false);
  });

  it('is built whole again when the room starts over', () => {
    const { world, stage } = fall(0);
    world.player.armour.downFor = 3;
    stage.draw(0);
    expect(bits(stage).length).toBeGreaterThan(0);
    world.player.armour.downFor = null;
    stage.draw(0);
    expect(bits(stage)).toEqual([]);
    expect(stage.mech.report().visible).toBe(true);
  });

  it('throws fewer sparks, and no flashes, with the flashes setting off', () => {
    const thrown = (calm: boolean): { sparks: number; flashes: number } => {
      const { world, stage, total } = fall(0);
      world.tuning.mech.hitFlashMs = calm ? 0 : 150;
      const out = { sparks: 0, flashes: 0 };
      const { throw: toss, inAir } = stage.marks;
      stage.marks.throw = (point, burst) => {
        out.sparks += burst.count;
        toss.call(stage.marks, point, burst);
      };
      stage.marks.inAir = (point, radius, look, share) => {
        out.flashes += 1;
        inAir.call(stage.marks, point, radius, look, share);
      };
      for (let n = 0; n < total; n++) {
        world.player.armour.downFor = n;
        stage.draw(0);
      }
      return out;
    };
    const calm = thrown(true);
    const usual = thrown(false);
    expect(calm.sparks).toBeGreaterThan(0);
    expect(calm.sparks).toBeLessThan(usual.sparks);
    expect(calm.flashes).toBe(0);
    expect(usual.flashes).toBeGreaterThan(0);
  });
});

describe('your mech’s lights', () => {
  /** The glows drawn in the air in the next frame, by radius and colour. */
  const glows = (stage: ReturnType<typeof show>) => {
    const drawn: { radius: number; look: MarkLook }[] = [];
    const { inAir } = stage.marks;
    stage.marks.inAir = (point, radius, look, share) => {
      drawn.push({ radius, look });
      inAir.call(stage.marks, point, radius, look, share);
    };
    return drawn;
  };

  it('glows at the muzzle with the heat bar, and goes a dull red when overheated', () => {
    const world = makeWorld(1, 0);
    const stage = show(world);
    stage.play(5);
    const drawn = glows(stage);
    const size = (): number => {
      drawn.length = 0;
      stage.draw(1);
      return Math.max(0, ...drawn.map((it) => it.radius));
    };
    const cold = size();
    const { heat } = world.player.weapon;
    heat.value = 50;
    const warm = size();
    heat.value = 100;
    const hot = size();
    expect(warm).toBeGreaterThan(cold);
    expect(hot).toBeGreaterThan(warm);
    heat.lockAge = 3;
    drawn.length = 0;
    stage.draw(1);
    // Redder than the light of any thruster.
    const red = drawn.map((it) => it.look.colour).find((c) => c.r > 0.3 && c.g < c.r * 0.2);
    expect(red).toBeDefined();
  });

  it('keeps no more than a light or two, however the heat goes up and down', () => {
    const world = makeWorld(1, 0);
    const stage = show(world);
    const drawn = glows(stage);
    for (let i = 0; i < 300; i++) {
      world.player.weapon.heat.value = (i * 0.37) % 95;
      stage.draw();
    }
    expect(new Set(drawn.map(({ look }) => look)).size).toBeLessThan(4);
  });

  it('never uses white, which is the hitbox’s alone', () => {
    const world = makeWorld(1, 0);
    world.player.weapon.heat.value = 100;
    const stage = show(world);
    const drawn = glows(stage);
    stage.play(10, { moveX: 1 });
    expect(drawn.length).toBeGreaterThan(0);
    for (const { look } of drawn) {
      const { r, g, b } = look.colour;
      expect(b, 'a warm light has little blue').toBeLessThan(r * 0.6);
      expect(g).toBeLessThan(r);
    }
  });

  it('grows no rounder in a dash at the knees of four legs with no back part over them', () => {
    const world = makeWorld(1, 0);
    world.player.build.legs = 'quad-legs';
    world.player.build.back = null;
    const stage = show(world);
    const drawn = glows(stage);
    // A round glow larger than at a walk could be taken for a bullet.
    const { thrusterWalkPx, thrusterDashPx } = tuning.mechLights;
    expect(thrusterDashPx).toBeGreaterThan(thrusterWalkPx);
    for (let i = 0; i < 8; i++) {
      stage.play(1, { moveX: 1, dash: i === 0 });
      drawn.length = 0;
      stage.draw(1);
      expect(Math.max(...drawn.map((it) => it.radius))).toBeLessThanOrEqual(thrusterWalkPx);
    }
  });

  it('grows at the thrusters on your back as you move and flares in a dash', () => {
    const world = makeWorld(1, 0);
    world.player.build.back = 'vector-jets';
    const stage = show(world);
    const drawn = glows(stage);
    const biggest = (steps: number, input: Parameters<typeof stage.play>[1]): number => {
      stage.play(steps, input);
      drawn.length = 0;
      stage.draw(1);
      return Math.max(...drawn.map((it) => it.radius));
    };
    const rest = biggest(30, {});
    const walk = biggest(40, { moveX: 1 });
    stage.play(30, {});
    const dash = biggest(1, { moveX: 1, dash: true });
    expect(walk).toBeGreaterThan(rest);
    expect(dash).toBeGreaterThan(walk);
  });
});
