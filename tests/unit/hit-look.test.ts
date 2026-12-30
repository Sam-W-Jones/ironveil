import { describe, expect, it } from 'vitest';
import { applySettings } from '../../src/save/applySettings';
import { fitPart } from '../../src/sim/build';
import { createEnemy, type Enemy } from '../../src/sim/enemies';
import { stepsIn } from '../../src/sim/time';
import type { World } from '../../src/sim/world';
import { HitFlash, ShotWatch } from '../../src/stage/hits';
import { roomYOf } from '../../src/stage/space';
import { show } from './stages';
import { makeWorld } from './worlds';

/** What a hit does to the look of what it lands on (plan, Phase 7). */

/** An empty room with one enemy 200 px to the right of the mech, which cannot be hurt and never moves on to a new phase. */
function facing(id: string): { world: World; enemy: Enemy } {
  const world = makeWorld(1, 0);
  world.arena = { ...world.arena, cover: [] };
  world.invulnerable = true;
  Object.assign(world.player, { x: 500, y: 400, prevX: 500, prevY: 400 });
  const def = { ...world.content.enemies.get(id)!, health: 1e9, phases: [] };
  const enemy = createEnemy(900, def, { x: 700, y: 400 }, Math.PI, world.rng);
  enemy.age = 10_000;
  world.enemies.push(enemy);
  return { world, enemy };
}

/** Holds the trigger on an enemy with a rotary cannon for five seconds, and notes what each frame shows. */
function underFire(id: string, frames = 1) {
  const { world, enemy } = facing(id);
  expect(fitPart(world.player.build, 'rightArm', 'rotary-cannon', world.content)).toBe(true);
  const stage = show(world);
  const flashes: number[] = [];
  let hits = 0;
  for (let i = 0; i < 300; i++) {
    for (let f = 1; f <= frames; f++) {
      if (f === 1) stage.play(1, { fire: true, aimAt: { x: enemy.x, y: enemy.y } }, 1);
      else stage.draw(f / frames);
      flashes.push(stage.enemies.report()[0]!.flash);
    }
    if (enemy.sinceHit === 0) hits += 1;
  }
  const lit = flashes.filter((flash) => flash > 0).length;
  const begun = flashes.filter((flash, i) => flash > (flashes[i - 1] ?? 0)).length;
  return { flashes, hits, lit: lit / flashes.length, begun, world };
}

describe('an enemy under steady fire', () => {
  it.each(['gatekeeper', 'loom', 'paragon', 'husk'])(
    'a %s shows a flash in under a third of frames, and no more than three in a second',
    (id) => {
      const { hits, lit, begun } = underFire(id);
      // It is hit far too often for each hit to flash.
      expect(hits).toBeGreaterThan(25);
      expect(begun).toBeGreaterThan(4);
      expect(begun).toBeLessThanOrEqual(15);
      expect(lit).toBeLessThan(1 / 3);
    },
  );

  it('flashes no more on a faster screen', () => {
    expect(underFire('gatekeeper', 3).lit).toBeLessThan(1 / 3);
  });

  it('lights a boss more weakly than the rest', () => {
    const boss = Math.max(...underFire('gatekeeper').flashes);
    const husk = Math.max(...underFire('husk').flashes);
    expect(boss).toBeGreaterThan(0.2);
    expect(boss).toBeLessThan(husk * 0.7);
  });
});

describe('a flash', () => {
  const [flashMs, gapMs] = [80, 340];

  it('starts at the first hit, and at the next only once the gap is over', () => {
    const flash = new HitFlash();
    expect(flash.strength(null, 10, flashMs, gapMs)).toBe(0);
    expect(flash.strength(0, 100, flashMs, gapMs)).toBe(1);
    const gap = stepsIn(gapMs);
    expect(flash.strength(0, 100 + gap - 1, flashMs, gapMs)).toBe(0);
    expect(flash.strength(0, 100 + gap, flashMs, gapMs)).toBe(1);
  });

  it('counts from the hit, not from the frame that first shows it', () => {
    expect(new HitFlash().strength(2, 50, flashMs, gapMs)).toBeCloseTo(1 - 2 / stepsIn(flashMs), 9);
  });

  it('never comes twice from one hit, even with no gap', () => {
    const flash = new HitFlash();
    const steps = stepsIn(flashMs);
    for (let since = 0; since < steps * 3; since++) {
      const strength = flash.strength(since, 20 + since, flashMs, 0);
      expect(strength).toBeCloseTo(Math.max(0, 1 - since / steps), 9);
    }
  });
});

describe('where a shot landed', () => {
  const shot = (x: number, y: number, vx: number, vy: number) =>
    ({
      capacity: 4,
      count: 1,
      x: Float64Array.of(x, 0, 0, 0),
      y: Float64Array.of(y, 0, 0, 0),
      vx: Float64Array.of(vx, 0, 0, 0),
      vy: Float64Array.of(vy, 0, 0, 0),
    }) as unknown as World['playerBullets'];
  const enemy = { x: 100, y: 100, def: { radius: 20 } } as Enemy;
  const you = { x: 100, y: 300 };

  it('is on the side its bullet came in by', () => {
    const watch = new ShotWatch();
    watch.note(shot(60, 100, 15, 0));
    expect(watch.wayTo(enemy, 2, you)).toBeCloseTo(Math.PI, 6);
    watch.note(shot(100, 60, 0, 15));
    expect(watch.wayTo(enemy, 2, you)).toBeCloseTo(-Math.PI / 2, 6);
  });

  it('is your side when no bullet was on its way in', () => {
    const watch = new ShotWatch();
    expect(watch.wayTo(enemy, 2, you)).toBeCloseTo(Math.PI / 2, 6);
    // One that flies past, one that flies away, and one still too far off.
    for (const near of [shot(60, 60, 15, 0), shot(60, 100, -15, 0), shot(0, 100, 15, 0)]) {
      watch.note(near);
      expect(watch.wayTo(enemy, 2, you)).toBeCloseTo(Math.PI / 2, 6);
    }
  });

  it('throws its sparks there, and leaves a glow, which the flashes setting takes away', () => {
    const landed = (flashes: boolean) => {
      const { world, enemy: husk } = facing('husk');
      applySettings({ flashes }, world.tuning);
      const stage = show(world);
      stage.play(5);
      const [sparks, glows]: { x: number; y: number }[][] = [[], []];
      const { throw: pass, inAir } = stage.marks;
      stage.marks.throw = (at, burst) => {
        const { tuning } = world;
        const tilt = (tuning.stage.tiltDeg * Math.PI) / 180;
        sparks!.push({ x: at.x, y: roomYOf({ tilt, plane: 0 }, at.z) });
        pass.call(stage.marks, at, burst);
      };
      stage.marks.inAir = (at, radius, look, share) => {
        if (radius === world.tuning.hits.glowPx * 0.4) glows!.push({ x: at.x, y: at.z });
        inAir.call(stage.marks, at, radius, look, share);
      };
      // The next step counts one on, to the moment of the hit.
      husk.sinceHit = -1;
      stage.play(1);
      return { sparks: sparks!, glows: glows!, husk, stage };
    };
    const { sparks, glows, husk, stage } = landed(true);
    expect(sparks).toHaveLength(1);
    // You stand to its left, and inside its circle is where its body is.
    expect(sparks[0]!.x).toBeLessThan(husk.x - husk.def.radius * 0.5);
    expect(sparks[0]!.x).toBeGreaterThan(husk.x - husk.def.radius);
    expect(sparks[0]!.y).toBeCloseTo(husk.y, 0);
    expect(glows).toHaveLength(1);
    expect(stage.enemies.report()[0]!.flash).toBeGreaterThan(0.5);

    const calm = landed(false);
    expect(calm.sparks).toHaveLength(1);
    expect(calm.glows).toHaveLength(0);
    expect(calm.stage.enemies.report()[0]!.flash).toBe(0);
  });
});
