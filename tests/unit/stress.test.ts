import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { createBulletStore } from '../../src/sim/bullets';
import { MAX_ENEMY_BULLETS } from '../../src/sim/limits';
import { createRng } from '../../src/sim/rng';
import { parseStress, topUpStress } from '../../src/sim/stress';
import { STEPS_PER_SECOND } from '../../src/sim/time';
import { arena, FLOOR, fitsIn } from './playerRoom';

const settings = defaultTuning().stress;

describe('parseStress', () => {
  it.each([
    ['200', 200],
    ['0', 0],
    ['007', 7],
    [String(MAX_ENEMY_BULLETS), MAX_ENEMY_BULLETS],
    ['99999', MAX_ENEMY_BULLETS],
    ['12345678901234567890', MAX_ENEMY_BULLETS],
  ])('reads %j as %i', (text, count) => {
    expect(parseStress(text)).toBe(count);
  });

  it.each([null, '', 'abc', '-5', '1.5', '1e3', ' 20', '20 ', '0x10'])(
    'treats %j as off',
    (text) => {
      expect(parseStress(text)).toBe(0);
    },
  );
});

describe('topUpStress', () => {
  const cover = [
    { x: 60, y: 60, w: 100, h: 60 },
    { x: 240, y: 160, w: 80, h: 80 },
  ];

  it('fills the store to N with bullets clear of walls and cover, at speeds in range', () => {
    const room = arena(cover);
    const bullets = createBulletStore(1000);
    topUpStress(bullets, 500, room, createRng(5), settings);
    expect(bullets.count).toBe(500);
    for (let i = 0; i < bullets.count; i++) {
      expect(fitsIn(room, { x: bullets.x[i], y: bullets.y[i] }, settings.radius)).toBe(true);
      expect(bullets.radius[i]).toBe(settings.radius);
      const speed = Math.hypot(bullets.vx[i], bullets.vy[i]) * STEPS_PER_SECOND;
      expect(speed).toBeGreaterThanOrEqual(settings.speedMin - 1e-9);
      expect(speed).toBeLessThanOrEqual(settings.speedMax + 1e-9);
    }
  });

  it('spreads bullets over the whole floor, heading every way', () => {
    const bullets = createBulletStore(400);
    topUpStress(bullets, 400, arena(), createRng(6), settings);
    const middleX = FLOOR.x + FLOOR.w / 2;
    const middleY = FLOOR.y + FLOOR.h / 2;
    const quarters = new Set<string>();
    const headings = new Set<string>();
    for (let i = 0; i < bullets.count; i++) {
      quarters.add(`${bullets.x[i] < middleX} ${bullets.y[i] < middleY}`);
      headings.add(`${bullets.vx[i] < 0} ${bullets.vy[i] < 0}`);
    }
    expect(quarters.size).toBe(4);
    expect(headings.size).toBe(4);
  });

  it('only adds what is missing, and never more than the store holds', () => {
    const bullets = createBulletStore(10);
    const rng = createRng(7);
    topUpStress(bullets, 4, arena(), rng, settings);
    const first = Array.from(bullets.x.subarray(0, 4));
    topUpStress(bullets, 50, arena(), rng, settings);
    expect(bullets.count).toBe(10);
    expect(Array.from(bullets.x.subarray(0, 4))).toEqual(first);
  });

  it('adds nothing, and returns, when no spot is clear', () => {
    const bullets = createBulletStore(10);
    topUpStress(bullets, 10, arena([{ ...FLOOR }]), createRng(8), settings);
    expect(bullets.count).toBe(0);
  });

  it('adds the same bullets for the same seed', () => {
    const fill = (seed: number) => {
      const bullets = createBulletStore(50);
      topUpStress(bullets, 50, arena(cover), createRng(seed), settings);
      return bullets;
    };
    expect(fill(9)).toEqual(fill(9));
    expect(fill(9)).not.toEqual(fill(10));
  });
});
