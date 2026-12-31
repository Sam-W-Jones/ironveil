import { expect, test } from 'playwright/test';
import { open, state, tuning, waitSteps } from './game';
import { openTitle, PAD, plugIn, push, setting, tap, trigger, unplug, untilMenu } from './menus';

/** A whole visit with a controller and nothing else (plan, Phase 6). */

test('begins, fights and pauses with a controller alone', async ({ page }) => {
  await plugIn(page);
  const errors = await openTitle(page);
  await tap(page, PAD.a);
  await untilMenu(page, 'new');
  await tap(page, PAD.a);
  await untilMenu(page, null);
  // The mouse's pointer goes away: the aim has a mark of its own.
  await expect(page.locator('body')).toHaveAttribute('data-device', 'pad');

  const from = (await waitSteps(page, 5)).player;
  await push(page, [0, -1], [1, 0]);
  await trigger(page, true);
  const moved = await waitSteps(page, 20);
  expect(moved.player.y).toBeLessThan(from.y - 10);
  expect(moved.player.aim).toBeCloseTo(0, 1);
  await expect.poll(async () => (await state(page)).bullets.player).toBeGreaterThan(0);
  await trigger(page, false);
  await push(page, [0, 1], [0, 0]);
  await tap(page, PAD.a);
  await expect.poll(async () => (await state(page)).player.dashCharge).toBeLessThan(1);
  await push(page, [0, 0], [0, 0]);

  await tap(page, PAD.start);
  await untilMenu(page, 'pause');
  await tap(page, PAD.down);
  await expect(page.getByRole('button', { name: /^How to play/ })).toBeFocused();
  await tap(page, PAD.down);
  await expect(page.getByRole('button', { name: 'Settings' })).toBeFocused();
  await tap(page, PAD.b);
  await untilMenu(page, null);
  await tap(page, PAD.select);
  await expect(page.getByRole('dialog', { name: 'Codex' })).toBeVisible();
  await tap(page, PAD.b);
  await expect(page.getByRole('dialog', { name: 'Codex' })).toBeHidden();

  // A touch of the keyboard, and the prompts are the keyboard's again.
  await page.keyboard.press('KeyG');
  await expect(page.locator('body')).toHaveAttribute('data-device', 'keys');
  expect(errors).toEqual([]);
});

test('the Text setting is reached and changed with a controller alone', async ({ page }) => {
  await plugIn(page);
  await openTitle(page, '?debug=1');
  const settings = page.getByRole('button', { name: 'Settings' });
  for (let i = 0; i < 8 && !(await settings.evaluate((e) => e === document.activeElement)); i++) {
    await tap(page, PAD.down);
  }
  await expect(settings).toBeFocused();
  await tap(page, PAD.a);
  await untilMenu(page, 'settings');
  const text = setting(page, 'Text');
  for (let i = 0; i < 12 && !(await text.evaluate((e) => e === document.activeElement)); i++) {
    await tap(page, PAD.down);
  }
  await expect(text).toBeFocused();
  await tap(page, PAD.a);
  await expect(page.getByLabel('words.scale', { exact: true })).toHaveValue(
    String(tuning.words.largeScale),
  );
  await expect(text).toContainText('Large');
});

test('a stick still pushed does nothing in the bay or the pause menu', async ({ page }) => {
  await plugIn(page);
  await open(page, 'seed=7&debug=1');
  await page.getByRole('button', { name: 'Drop part' }).click();
  await expect.poll(async () => (await state(page)).salvage.length).toBe(1);
  // Walking up as you press X, the bay stays on the part it opened on.
  await push(page, [0, -1], [0, 0]);
  await waitSteps(page, 10);
  await tap(page, PAD.x);
  await expect.poll(async () => (await state(page)).refit).not.toBeNull();
  const { refit } = await state(page);
  await page.waitForTimeout(700);
  expect((await state(page)).refit).toMatchObject({
    selected: refit!.selected,
    salvageId: refit!.salvageId,
  });
  await push(page, [0, 0], [0, 0]);
  await tap(page, PAD.b);
  await expect.poll(async () => (await state(page)).refit).toBeNull();

  await push(page, [0, 1], [0, 0]);
  await waitSteps(page, 10);
  await tap(page, PAD.start);
  await untilMenu(page, 'pause');
  await page.waitForTimeout(700);
  await expect(page.getByRole('button', { name: /^Resume/ })).toBeFocused();
});

test('pulling the controller out pauses the fight, also with a second one there', async ({
  page,
}) => {
  await plugIn(page, true);
  await open(page, 'seed=7');
  await push(page, [0, -1], [0, 0]);
  await waitSteps(page, 10);
  await expect(page.locator('body')).toHaveAttribute('data-device', 'pad');
  await unplug(page);
  await untilMenu(page, 'pause');
});

test('aims where the stick points as it walks, however few frames are drawn', async ({ page }) => {
  await plugIn(page);
  // Every frame takes long enough for the most steps one may run.
  await page.addInitScript(() => {
    const real = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (draw) =>
      real((time) => {
        const until = performance.now() + 80;
        while (performance.now() < until);
        draw(time);
      });
  });
  // With a bullet in it, the sandbox has no Husk for the aim to be drawn to.
  await open(page, 'seed=1&mode=sandbox&stress=1');
  await push(page, [0, -1], [1, 0]);
  const from = (await waitSteps(page, 8)).player;
  for (let i = 0; i < 4; i++) {
    const { player } = await waitSteps(page, 4);
    expect(Math.abs(player.aim)).toBeLessThan(0.03);
  }
  expect((await state(page)).player.y).toBeLessThan(from.y - 20);
});

test('a controller chooses a threat level with the stick, and begins at it', async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('ironveil.save') === null) {
      localStorage.setItem('ironveil.save', JSON.stringify({ won: { start: 5 } }));
    }
  });
  await plugIn(page);
  await openTitle(page);
  await tap(page, PAD.a);
  await untilMenu(page, 'new');
  const row = page.getByRole('button', { name: /^Threat level/ });
  await expect(row).toContainText('0');
  // The first build has the focus: right on the stick raises its level.
  await push(page, [1, 0], [0, 0]);
  await expect(row).not.toContainText(/^Threat level\s*0/);
  await push(page, [0, 0], [0, 0]);
  const shown = Number((await row.textContent())!.replace(/\D/g, ''));
  expect(shown).toBeGreaterThan(0);
  await tap(page, PAD.a);
  await untilMenu(page, null);
  expect((await waitSteps(page, 2)).run!.level).toBe(shown);
});
