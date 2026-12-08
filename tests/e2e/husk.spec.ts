import { expect, test, type Page } from 'playwright/test';
import { warningRadius } from '../../src/game/effects';
import type { EnemyState, TestState } from '../../src/game/testHook';
import {
  colourAt,
  freeze,
  near,
  nearer,
  quietRoom,
  rgb,
  start,
  state,
  toPage,
  tuning,
  unfreeze,
} from './game';

const poll = <T>(read: () => Promise<T>) => expect.poll(read, { timeout: 15_000, intervals: [50] });

/** The colour half way from an enemy's centre to its edge, on its back, away from its gun. */
async function backOf(page: Page, enemy: EnemyState): Promise<number[]> {
  const back = enemy.facing + Math.PI;
  const x = enemy.x + (Math.cos(back) * enemy.radius) / 2;
  const y = enemy.y + (Math.sin(back) * enemy.radius) / 2;
  return colourAt(page, await toPage(page, x, y));
}

/** Whether all of an enemy is inside the view. */
function inView(enemy: EnemyState, { camera }: TestState): boolean {
  const left = enemy.x - enemy.radius - camera.scrollX;
  const top = enemy.y - enemy.radius - camera.scrollY;
  return (
    left > 0 &&
    top > 0 &&
    left + 2 * enemy.radius < camera.width &&
    top + 2 * enemy.radius < camera.height
  );
}

test('Husks arrive together away from you, warn and flash while they warm up, then close in', async ({
  page,
}) => {
  const errors = await start(page, '&debug=1');
  await page.getByRole('checkbox', { name: 'invulnerable' }).check();
  // The pointer is over the panel, so stop the view leaning toward it.
  await page.getByLabel('camera.lean', { exact: true }).fill('0');
  // A long warmup, so the checks below finish inside it on a slow machine.
  await page.getByLabel('enemies.warmupMs').fill('3000');
  // A wide warning ring, so a pixel check cannot miss it.
  await page.getByLabel('husk.warningWidth').fill('6');
  await poll(async () => (await state(page)).enemies.length).toBe(tuning.enemies.count);
  const arrived = await state(page);
  for (const enemy of arrived.enemies) {
    expect(enemy.active).toBe(false);
    const away = Math.hypot(enemy.x - arrived.player.x, enemy.y - arrived.player.y);
    expect(away).toBeGreaterThanOrEqual(tuning.enemies.spawnDistance);
  }

  // One the view shows. Seed 1 always puts them in the same places.
  const husk = arrived.enemies.find((enemy) => inView(enemy, arrived));
  if (!husk) throw new Error('no Husk in view');
  const index = arrived.enemies.indexOf(husk);

  // The spawn warning: a ring that closes onto it as it warms up. Looked at
  // on the side toward you, where the view has room.
  await freeze(page);
  const warming = (await state(page)).enemies[index]!;
  expect(warming.active).toBe(false);
  const { warningScale, warningColor } = tuning.husk;
  const ring = warningRadius(warming.age, 3000, warming.radius, warningScale);
  expect(ring).toBeGreaterThan(warming.radius + 6);
  const onRing = await toPage(
    page,
    warming.x + Math.cos(warming.facing) * ring,
    warming.y + Math.sin(warming.facing) * ring,
  );
  expect(near(await colourAt(page, onRing), rgb(warningColor))).toBe(true);
  await unfreeze(page);

  const body = rgb(tuning.husk.bodyColor);
  const seen: number[][] = [];
  for (let k = 0; k < 8; k++) {
    await freeze(page);
    seen.push(await backOf(page, husk));
    await unfreeze(page);
    await page.waitForTimeout(70);
  }
  // Full strength and faint, by turns.
  expect(seen.some((colour) => near(colour, body))).toBe(true);
  expect(seen.some((colour) => colour.every((value, i) => value < body[i]! - 20))).toBe(true);

  // Once warm, it walks toward you.
  const distance = (s: TestState) => {
    const enemy = s.enemies[index]!;
    return Math.hypot(enemy.x - s.player.x, enemy.y - s.player.y);
  };
  await poll(async () => distance(await state(page))).toBeLessThan(distance(arrived) - 20);
  expect(errors).toEqual([]);
});

test('the spawn button adds one at once, and your bullets flash it and wear it down until it bursts', async ({
  page,
}) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  await page.getByRole('checkbox', { name: 'invulnerable' }).check();
  // Close, so no cover comes between you.
  await page.getByText('enemies.json', { exact: true }).click();
  await page.getByLabel('husk.preferredRange').fill('120');
  // A long hit flash, and a burst that stays at the Husk's edge, wide and
  // slow, so pixel checks land inside them on a slow machine.
  await page.getByLabel('husk.hitFlashMs').fill('500');
  await page.getByLabel('husk.deathMs').fill('2000');
  await page.getByLabel('husk.deathScale').fill('1');
  await page.getByLabel('husk.deathWidth').fill('6');
  await page.getByRole('button', { name: 'Spawn enemy' }).click();
  await poll(async () => (await state(page)).enemies.length).toBe(1);
  await expect(page.locator('#debug-panel .status')).toContainText('enemies 1');
  await poll(async () => (await state(page)).enemies[0]?.active).toBe(true);

  // Once it is in view, hold the trigger, keeping the aim on it as it comes,
  // until `done` says its health is low enough; then let go. Freezing the
  // game lets go of the trigger too, as losing focus does.
  const full = (await state(page)).enemies[0]!.health;
  const fireUntil = async (done: (health: number) => boolean) => {
    let pressed = false;
    await poll(async () => {
      const now = await state(page);
      const [husk] = now.enemies;
      const health = husk?.health ?? 0;
      if (husk && !done(health) && inView(husk, now)) {
        const aim = await toPage(page, husk.x, husk.y);
        await page.mouse.move(aim.x, aim.y);
        if (!pressed) await page.mouse.down();
        pressed = true;
      }
      return done(health);
    }).toBe(true);
    await page.mouse.up();
  };

  // Hit and still alive, it flashes: its body turns toward the hit colour.
  await fireUntil((health) => health < full - 1);
  await freeze(page);
  const hurt = (await state(page)).enemies[0];
  if (!hurt) throw new Error('the Husk died too soon');
  const { hitColor, bodyColor } = tuning.husk;
  expect(nearer(await backOf(page, hurt), rgb(hitColor), rgb(bodyColor))).toBe(true);
  await unfreeze(page);

  // Killed, it is gone, and a ring bursts where it was.
  await fireUntil((health) => health <= 0);
  await freeze(page);
  const after = await state(page);
  expect(after.enemies).toEqual([]);
  const burst = after.bursts.at(-1);
  if (!burst) throw new Error('no burst');
  // Beside it, off the line your bullets flew along.
  const across = Math.atan2(after.player.y - burst.y, after.player.x - burst.x) + Math.PI / 2;
  const onBurst = await toPage(
    page,
    burst.x + Math.cos(across) * burst.radius,
    burst.y + Math.sin(across) * burst.radius,
  );
  const floor = rgb(tuning.room.floorColor);
  expect(nearer(await colourAt(page, onBurst), rgb(hitColor), floor)).toBe(true);
  // The clicks above started the sound, so each hit and the kill were heard.
  expect(after.sound.played.hit).toBeGreaterThan(0);
  expect(after.sound.played.kill).toBe(1);
  await unfreeze(page);
  await expect(page.locator('#debug-panel .status')).toContainText('enemies 0');
  expect(errors).toEqual([]);
});
