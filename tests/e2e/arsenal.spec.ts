import { expect, test } from 'playwright/test';
import parts from '../../src/data/parts.json' with { type: 'json' };
import patterns from '../../src/data/patterns.json' with { type: 'json' };
import type { TestState } from '../../src/game/testHook';
import { aimAt, aimAtEnemy, fit, gapTo, oneHusk, poll, theEnemy, watchPeaks } from './foes';
import { quietRoom, start, state, waitSteps } from './game';

/** The new arms at work (plan, Phase 4: parts), each through the real page. */

/** What parts.json says of the arms these tests use. */
interface ArmData {
  readonly fireRate: number;
  readonly heatPerShot: number;
  readonly spinUpMs?: number;
  readonly auto?: { readonly range: number };
  readonly sweep?: { radius: number; arcDeg: number; damage: number; ms: number };
  readonly shield?: { heatPerBullet: number };
}
const armOf = (id: string): ArmData => {
  const part = parts.find((each) => each.id === id);
  if (!part) throw new Error(`no ${id} part`);
  return part as unknown as ArmData;
};
const patternOf = (id: string) => {
  const pattern = patterns.find((each) => each.id === id);
  if (!pattern) throw new Error(`no ${id} pattern`);
  return pattern;
};

const { sweep: bladeSweep, heatPerShot: bladeHeat } = armOf('arc-blade');
const { shield: shieldData } = armOf('bulwark-shield');
const rotary = armOf('rotary-cannon');
const { lob } = patternOf('siege-mortar');
const { auto } = armOf('spotter-drone');
if (!bladeSweep || !shieldData || !rotary.spinUpMs || !lob || !auto) {
  throw new Error('parts.json no longer describes these arms as the tests expect');
}

/** Steps in a time, as the simulation counts them: 60 a second. */
const stepsOf = (ms: number): number => Math.round((ms * 60) / 1000);

test('the arc blade sweeps once a click, hurts what is in its arc, and cuts enemy bullets down', async ({
  page,
}) => {
  test.slow();
  const errors = await start(page, '&debug=1');
  await fit(page, { leftArm: 'arc-blade', rightArm: '' });
  // A Husk that walks up close and has a great deal of health, so it can be cut many times.
  await oneHusk(page, { range: 40 });
  await poll(async () => {
    const { enemy, now } = await theEnemy(page);
    return gapTo(now, enemy);
  }).toBeLessThan(bladeSweep.radius - 20);
  const full = (await theEnemy(page)).enemy.health;
  expect((await state(page)).weapon.heat).toBe(0);

  // One click is one sweep, and it costs the blade's heat.
  const click = await watchPeaks(page);
  await aimAtEnemy(page);
  await page.mouse.down();
  await page.mouse.up();
  await poll(async () => (await theEnemy(page)).enemy.health).toBeLessThan(full);
  // Longer than the blade's wait between sweeps, so a second would have landed by now.
  await waitSteps(page, 60);
  expect((await theEnemy(page)).enemy.health).toBe(full - bladeSweep.damage);
  expect((await click.stop()).heat).toBeGreaterThanOrEqual(bladeHeat);

  // An enemy it hurts loses the volley it was about to fire. This one is to go on firing.
  await page.getByLabel('stagger.ms').fill('0');

  // Held, it sweeps again and again. A sweep leaves no enemy bullet in its arc
  // while it cuts, though the Husk fires straight through that arc.
  const half = (bladeSweep.arcDeg / 2) * (Math.PI / 180);
  const watch = await page.evaluateHandle(
    ({ reach, half, cutting }) => {
      const seen = { done: false, cutting: 0, missed: 0, between: 0 };
      const look = (): void => {
        const hook = window.ironveil?.state();
        if (hook) {
          const { x, y, aim } = hook.player;
          const since = hook.weapon.sinceShot;
          const inside = hook.bullets.firstEnemy.filter((bullet) => {
            const angle = Math.atan2(bullet.y - y, bullet.x - x);
            const off = Math.abs(Math.atan2(Math.sin(angle - aim), Math.cos(angle - aim)));
            // Well inside, so a bullet at the rim does not count.
            return Math.hypot(bullet.x - x, bullet.y - y) <= reach - 8 && off <= half - 0.2;
          }).length;
          if (since !== null && since < cutting) {
            seen.cutting += 1;
            seen.missed += inside;
          } else if (since === null || since > cutting + 3) {
            seen.between += inside > 0 ? 1 : 0;
          }
        }
        if (!seen.done) requestAnimationFrame(look);
      };
      look();
      return seen;
    },
    { reach: bladeSweep.radius, half, cutting: stepsOf(bladeSweep.ms) - 1 },
  );
  await aimAtEnemy(page);
  await page.mouse.down();
  await waitSteps(page, 300);
  await page.mouse.up();
  const seen = await watch.evaluate((each) => {
    each.done = true;
    return each;
  });
  expect(seen.cutting, 'frames seen mid-sweep').toBeGreaterThan(3);
  expect(seen.between, 'frames with a bullet in the arc, between sweeps').toBeGreaterThan(0);
  expect(seen.missed, 'bullet frames in the arc, mid-sweep').toBe(0);
  expect(errors).toEqual([]);
});

test('the bulwark shield stops the bullets it faces, which heats the guns, until it is let go', async ({
  page,
}) => {
  test.slow();
  const errors = await start(page, '&debug=1');
  await fit(page, { leftArm: 'bulwark-shield', rightArm: '' });
  // A Husk that stops at a distance and fires at you, and this time you can be hit.
  await oneHusk(page, { range: 150, hurts: true });
  await poll(async () => (await state(page)).invulnerableToggle).toBe(false);
  const pips = (await state(page)).mech.armour.pips;
  expect((await state(page)).weapon.heat).toBe(0);

  // Held up and kept on the Husk for five seconds of its fire.
  await aimAtEnemy(page);
  await page.mouse.down();
  await waitSteps(page, 20);
  const watch = await watchPeaks(page);
  const target = (await state(page)).tick + 300;
  await poll(async () => {
    await aimAtEnemy(page);
    return (await state(page)).tick;
  }).toBeGreaterThanOrEqual(target);
  const held = await watch.stop();
  expect(held.enemyBullets, 'the Husk fired').toBeGreaterThan(0);
  expect(held.pips, 'pips lost behind the shield').toBe(pips);
  expect(held.heat, 'heat from stopped bullets').toBeGreaterThanOrEqual(shieldData.heatPerBullet);
  expect((await state(page)).player.offline).toEqual([]);

  // Let go, the next volley gets through.
  await page.mouse.up();
  await poll(async () => (await state(page)).player.pips).toBeLessThan(pips);
  expect(errors).toEqual([]);
});

test('the rotary cannon fires faster the longer it is held', async ({ page }) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  await fit(page, { rightArm: 'rotary-cannon', leftArm: '' });
  const { player } = await state(page);
  await aimAt(page, { x: player.x + 300, y: player.y });
  await poll(async () => Math.abs((await state(page)).player.aim)).toBeLessThan(0.01);
  const gun = (await state(page)).mech.guns.rightArm;
  const speed = patternOf('rotary-cannon').speed;
  const fullGap = speed / rotary.fireRate;

  /** The mean gap between neighbouring bullets in the air, along the aim: fast fire packs them close. */
  const meanGap = (now: TestState): { gap: number; bullets: number } => {
    const along = now.bullets.firstPlayer
      .map((bullet) => (bullet.x - now.player.x) * Math.cos(now.player.aim))
      .sort((a, b) => a - b);
    const gaps = along.slice(1).map((value, i) => value - along[i]!);
    return { gap: gaps.reduce((sum, each) => sum + each, 0) / gaps.length, bullets: along.length };
  };

  await page.mouse.down();
  const began = (await state(page)).tick;
  const early = await waitSteps(page, 24);
  const late = await waitSteps(page, stepsOf(rotary.spinUpMs!) + 20 - (early.tick - began));
  await page.mouse.up();
  expect(gun?.spin).toMatchObject({ upMs: rotary.spinUpMs });
  const soon = meanGap(early);
  const later = meanGap(late);
  expect(soon.bullets).toBeGreaterThanOrEqual(3);
  expect(later.bullets).toBeGreaterThanOrEqual(8);
  // Fully spun up, the gap is the bullets' speed over the full fire rate, give or take a step's rounding.
  expect(later.gap).toBeGreaterThan(fullGap * 0.8);
  expect(later.gap).toBeLessThan(fullGap * 1.25);
  // The first moments are much slower.
  expect(soon.gap).toBeGreaterThan(later.gap * 1.5);
  expect(errors).toEqual([]);
});

test("the missile pod's shots bend toward an enemy", async ({ page }) => {
  const errors = await start(page, '&debug=1');
  await fit(page, { rightArm: 'missile-pod', leftArm: '' });
  // One Husk that stays where it is, a long way off.
  await oneHusk(page);

  // Every frame after the shot, how far the most crooked missile points
  // from the Husk: the shots fan out first, and a poll comes too late for it.
  const watch = await page.evaluateHandle(() => {
    const seen = { done: false, frames: [] as { tick: number; crooked: number }[] };
    const look = (): void => {
      const hook = window.ironveil?.state();
      const enemy = hook?.enemies[0];
      if (hook && enemy && hook.bullets.player > 1) {
        const crooked = hook.bullets.firstPlayer.map((bullet) => {
          const heading = Math.atan2(bullet.y - bullet.prevY, bullet.x - bullet.prevX);
          const bearing = Math.atan2(enemy.y - bullet.y, enemy.x - bullet.x);
          return Math.abs(Math.atan2(Math.sin(bearing - heading), Math.cos(bearing - heading)));
        });
        seen.frames.push({ tick: hook.tick, crooked: Math.max(...crooked) });
      }
      if (!seen.done) requestAnimationFrame(look);
    };
    look();
    return seen;
  });
  await aimAtEnemy(page);
  await page.mouse.down();
  await page.mouse.up();
  await poll(async () => (await watch.evaluate((seen) => seen.frames.length)) > 8).toBe(true);
  const { frames } = await watch.evaluate((seen) => {
    seen.done = true;
    return seen;
  });
  const first = frames[0]!;
  const later = frames.find(({ tick }) => tick >= first.tick + 12)!;
  // The pod's shots fan out, and then curve in: at least 11 degrees straighter in 12 steps.
  expect(first.crooked).toBeGreaterThan(0.3);
  expect(later.crooked).toBeLessThan(first.crooked - 0.2);
  expect(errors).toEqual([]);
});

test("the siege mortar's shell lands where it is pointed, after its flight, and hurts what is there", async ({
  page,
}) => {
  test.slow();
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  // A key the game does not use starts the sound, which counts the landing.
  await page.keyboard.press('KeyG');
  await fit(page, { rightArm: 'siege-mortar', leftArm: '' });
  await oneHusk(page, { range: 150 });
  await poll(async () => {
    const { enemy, now } = await theEnemy(page);
    return gapTo(now, enemy);
  }).toBeLessThan(170);
  const full = (await theEnemy(page)).enemy.health;
  expect((await state(page)).sound.played.landing).toBe(0);

  const watch = await watchPeaks(page);
  await aimAtEnemy(page);
  const before = await state(page);
  await page.mouse.down();
  await page.mouse.up();
  // The shell is in the air, not a bullet: nothing of yours flies until it lands.
  await waitSteps(page, 10);
  expect((await state(page)).sound.played.landing).toBe(0);
  expect((await state(page)).bullets.player).toBe(0);
  await poll(async () => (await state(page)).sound.played.landing).toBe(1);
  const landed = await state(page);
  const flight = stepsOf(lob.flightMs);
  expect(landed.tick - before.tick).toBeGreaterThan(flight * 0.6);
  expect(landed.tick - before.tick).toBeLessThan(flight + 60);
  // It lands on the Husk, which loses the shell's damage at least (the burst's bullets add to it).
  await poll(async () => (await theEnemy(page)).enemy.health).toBeLessThanOrEqual(
    full - lob.landDamage,
  );
  const seen = await watch.stop();
  expect(seen.health).toBeLessThanOrEqual(full - lob.landDamage);
  // One click, one shell.
  expect((await state(page)).sound.played.landing).toBe(1);
  expect(errors).toEqual([]);
});

test('the spotter drone fires by itself at an enemy in range, with no button held', async ({
  page,
}) => {
  test.slow();
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  await page.keyboard.press('KeyG');
  await fit(page, { rightArm: 'spotter-drone', leftArm: '' });
  // With nothing to see, it holds its fire.
  await waitSteps(page, 90);
  expect((await state(page)).bullets.player).toBe(0);
  expect((await state(page)).sound.played.rightShot).toBe(0);

  // A Husk walks up to within the drone's sight. Nothing is pressed, and the pointer stays off the game.
  await oneHusk(page, { range: 150 });
  const full = (await theEnemy(page)).enemy.health;
  const watch = await watchPeaks(page);
  await poll(async () => (await theEnemy(page)).enemy.health).toBeLessThan(full);
  const seen = await watch.stop();
  expect(seen.playerBullets).toBeGreaterThan(0);
  const now = await state(page);
  expect(now.sound.played.rightShot).toBeGreaterThan(0);
  expect(now.weapon.heat).toBeGreaterThan(0);
  expect(gapTo(now, now.enemies[0]!)).toBeLessThanOrEqual(auto.range + 30);
  expect(errors).toEqual([]);
});
