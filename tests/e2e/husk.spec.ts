import { expect, test, type Page } from 'playwright/test';
import type { EnemyState, TestState } from '../../src/game/testHook';
import {
  colourAt,
  freeze,
  near,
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

test('Husks arrive together away from you, flash while they warm up, then close in', async ({
  page,
}) => {
  const errors = await start(page, '&debug=1');
  await page.getByRole('checkbox', { name: 'invulnerable' }).check();
  // The pointer is over the panel, so stop the view leaning toward it.
  await page.getByLabel('camera.lean', { exact: true }).fill('0');
  // A long warmup, so the checks below finish inside it on a slow machine.
  await page.getByLabel('enemies.warmupMs').fill('3000');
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
  const index = arrived.enemies.indexOf(husk);
  const distance = (s: TestState) => {
    const enemy = s.enemies[index]!;
    return Math.hypot(enemy.x - s.player.x, enemy.y - s.player.y);
  };
  await poll(async () => distance(await state(page))).toBeLessThan(distance(arrived) - 20);
  expect(errors).toEqual([]);
});

test('the spawn button adds one at once, and your bullets wear it down until it is gone', async ({
  page,
}) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  await page.getByRole('checkbox', { name: 'invulnerable' }).check();
  // Close, so no cover comes between you.
  await page.getByText('enemies.json', { exact: true }).click();
  await page.getByLabel('husk.preferredRange').fill('120');
  await page.getByRole('button', { name: 'Spawn enemy' }).click();
  await poll(async () => (await state(page)).enemies.length).toBe(1);
  await expect(page.locator('#debug-panel .status')).toContainText('enemies 1');
  await poll(async () => (await state(page)).enemies[0]?.active).toBe(true);

  // Once it is in view, hold the trigger, keeping the aim on it as it comes.
  const full = (await state(page)).enemies[0]!.health;
  let pressed = false;
  let lowest = full;
  await poll(async () => {
    const now = await state(page);
    const [husk] = now.enemies;
    if (!husk) return 0;
    lowest = Math.min(lowest, husk.health);
    if (inView(husk, now)) {
      const aim = await toPage(page, husk.x, husk.y);
      await page.mouse.move(aim.x, aim.y);
      if (!pressed) await page.mouse.down();
      pressed = true;
    }
    return husk.health;
  }).toBe(0);
  await page.mouse.up();
  expect(lowest).toBeLessThan(full);
  await expect(page.locator('#debug-panel .status')).toContainText('enemies 0');
  expect(errors).toEqual([]);
});
