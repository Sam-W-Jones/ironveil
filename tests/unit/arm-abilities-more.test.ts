import { describe, expect, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import { checkBursts } from '../../src/data/patternChecks';
import { ArmPartSchema, PatternDefSchema, type PatternDef } from '../../src/data/schemas';
import { stepBullets, spawnBullet, createBulletStore } from '../../src/sim/bullets';
import { burnDamage } from '../../src/sim/burn';
import { createEmitter, startPattern, stepEmitter } from '../../src/sim/patterns';
import { Rng } from '../../src/sim/rng';
import { openRoom } from './foes';
import { muzzle, pattern, room } from './patternRun';
import { put } from './foes';
import { defaultTuning } from '../../src/config/tuning';
import { NO_INPUT } from '../../src/sim/player';
import { stepsIn } from '../../src/sim/time';
import { step } from '../../src/sim/world';

/** The abilities the arms' upgrades needed, each alone: wandering, locking on, burning, and what data may say of them. */

/** Fires a pattern of homing bullets and flies them for `steps`, with these targets. */
function fly(
  changes: object,
  steps: number,
  targets: { x: number; y: number; id?: number }[] = [],
) {
  const bullets = createBulletStore(64);
  const emitter = createEmitter();
  startPattern(emitter, pattern({ speed: 300, homing: 240, ...changes }));
  stepEmitter(emitter, muzzle({ x: 500, y: 500, facing: 0 }), bullets, room(), new Rng(4));
  for (let k = 0; k < steps; k++) stepBullets(bullets, room(), targets, 1);
  return bullets;
}

const way = (b: ReturnType<typeof fly>, i = 0): number => Math.atan2(b.vy[i], b.vx[i]);

describe('a bullet that wanders', () => {
  const wander = { wanderMs: 500, curlDeg: 180 };

  it('curves to one side or the other for its time, ignoring a target straight ahead, then homes', () => {
    const ahead = [{ x: 900, y: 500, id: 1 }];
    const early = fly(wander, 20, ahead);
    expect(Math.abs(way(early))).toBeGreaterThan(0.4);
    // Once the time is up it turns back toward what is ahead.
    const late = fly(wander, 90, ahead);
    expect(Math.abs(way(late))).toBeLessThan(Math.abs(way(early)));
    expect(late.wander[0]).toBeLessThanOrEqual(0);
  });

  it('is the same every time the same seed fires it, and goes both ways among many', () => {
    const volley = { ...wander, bulletsPerVolley: 12, spreadDeg: 120 };
    const a = fly(volley, 15);
    const b = fly(volley, 15);
    expect([...a.vx.slice(0, 12)]).toEqual([...b.vx.slice(0, 12)]);
    const turns = Array.from({ length: 12 }, (_, i) => Math.sign(a.curl[i]!));
    expect(turns).toContain(1);
    expect(turns).toContain(-1);
  });

  it('keeps its speed all the way round, and takes as many steps under a slowed pace', () => {
    const bullets = fly(wander, 10);
    expect(Math.hypot(bullets.vx[0]!, bullets.vy[0]!)).toBeCloseTo(5, 6);
    const slow = createBulletStore(8);
    const emitter = createEmitter();
    startPattern(emitter, pattern({ speed: 300, homing: 240, ...wander }));
    stepEmitter(emitter, muzzle(), slow, room(), new Rng(4));
    const steps = stepsIn(500);
    for (let k = 0; k < steps; k++) stepBullets(slow, room(), [], 0.5);
    expect(slow.wander[0]).toBeCloseTo(steps / 2, 6);
  });
});

describe('a bullet sent after one enemy', () => {
  it('goes for it, though another is nearer, and for the nearest once it is gone', () => {
    const store = createBulletStore(8);
    spawnBullet(store, 500, 500, 0, 300, 3, {
      damage: 1,
      range: Infinity,
      pierce: 0,
      homing: 0.2,
      seeks: 7,
    });
    const far = { x: 500, y: 100, id: 7 };
    const near = { x: 560, y: 560, id: 8 };
    for (let k = 0; k < 20; k++) stepBullets(store, room(), [near, far], 1);
    expect(store.vy[0]).toBeLessThan(0);
    for (let k = 0; k < 25; k++) stepBullets(store, room(), [near], 1);
    expect(store.vy[0]).toBeGreaterThan(0);
  });
});

describe('a burning shot', () => {
  const rules = defaultTuning().enemies;

  it('adds its burn for each hit that follows another within the gap, up to a most', () => {
    const world = openRoom();
    const enemy = put(world, 'husk', { x: 700, y: 450 });
    const adds: number[] = [];
    for (let k = 0; k < 12; k++) {
      adds.push(burnDamage(enemy, 0.5, rules));
      enemy.sinceHit = 0;
    }
    expect(adds[0]).toBe(0);
    expect(adds[1]).toBe(0.5);
    expect(adds[11]).toBe(0.5 * rules.burnMost);
  });

  it('starts again after a gap, and when it has never been hit', () => {
    const world = openRoom();
    const enemy = put(world, 'husk', { x: 700, y: 450 });
    enemy.burn = 5;
    enemy.sinceHit = stepsIn(rules.burnGapMs) + 1;
    expect(burnDamage(enemy, 1, rules)).toBe(0);
    enemy.burn = 5;
    enemy.sinceHit = null;
    expect(burnDamage(enemy, 1, rules)).toBe(0);
  });

  it('is out after a gap, so that a hit of another arm does not light it again', () => {
    const world = openRoom();
    const enemy = put(world, 'husk', { x: 700, y: 450 });
    enemy.burn = 5;
    enemy.sinceHit = 0;
    const gap = stepsIn(rules.burnGapMs);
    for (let k = 0; k < gap; k++) step(world, NO_INPUT);
    expect(enemy.burn).toBe(5);
    step(world, NO_INPUT);
    expect(enemy.burn).toBe(0);
    enemy.sinceHit = 0;
    expect(burnDamage(enemy, 1, rules)).toBe(1);
  });
});

describe('what the data may say of them', () => {
  const content = loadBuiltInContent();
  const part = (fields: object) =>
    ArmPartSchema.safeParse({ ...content.parts.get('autocannon'), id: 'x', ...fields }).success;
  const rotary = content.parts.get('rotary-cannon')!;
  const has = (patch: object) => ArmPartSchema.safeParse({ ...rotary, id: 'x', ...patch }).success;

  it('lets a gun with a spin-up grind, and no other', () => {
    const grind = { radius: 50, arcDeg: 90, spinShare: 0.9, heatPerBullet: 1 };
    expect(has({ grind })).toBe(true);
    expect(part({ grind })).toBe(false);
  });

  it('lets a plain gun paint, and not one that charges, spins up or aims itself', () => {
    const paint = { max: 6, markMs: 150, reach: 30 };
    expect(part({ paint })).toBe(true);
    expect(has({ paint })).toBe(false);
    expect(part({ paint, auto: { range: 200 } })).toBe(false);
  });

  it('makes a drone a pair or sent out, never both', () => {
    expect(part({ auto: { range: 200, count: 2 } })).toBe(true);
    expect(part({ auto: { range: 200, sent: { leash: 300 } } })).toBe(true);
    expect(
      ArmPartSchema.safeParse({
        ...content.parts.get('spotter-drone'),
        id: 'x',
        auto: { range: 200, count: 2, sent: { leash: 300 } },
      }).success,
    ).toBe(false);
  });

  it('refuses a bullet that wanders without curling or homing, and a shell that burns', () => {
    const base = content.patterns.get('missile-pod')!;
    const ok = (fields: object): boolean =>
      PatternDefSchema.safeParse({ ...base, ...fields }).success;
    expect(ok({ wanderMs: 400, curlDeg: 100 })).toBe(true);
    expect(ok({ wanderMs: 400 })).toBe(false);
    expect(ok({ curlDeg: 100 })).toBe(false);
    expect(ok({ wanderMs: 400, curlDeg: 100, homing: 0 })).toBe(false);
    expect(ok({ burns: 0.2 })).toBe(true);
    expect(ok({ burns: -1 })).toBe(false);
    const shell = content.patterns.get('siege-mortar')!;
    expect(PatternDefSchema.safeParse({ ...shell, burns: 0.2 }).success).toBe(false);
  });

  it('lets a shell burst into shells only where each lands a set distance off', () => {
    const shell = content.patterns.get('siege-mortar')!;
    const lobs = (reach?: number): PatternDef => ({
      ...shell,
      id: 'throws',
      burst: undefined,
      lob: { ...shell.lob!, ...(reach !== undefined && { reach }) },
    });
    const patterns = (inner: PatternDef) =>
      new Map<string, PatternDef>([
        [inner.id, inner],
        ['over', { ...shell, id: 'over', burst: inner.id }],
      ]);
    expect(() => checkBursts(patterns(lobs(90)))).not.toThrow();
    expect(() => checkBursts(patterns(lobs()))).toThrow(/lob\.reach/);
  });
});
