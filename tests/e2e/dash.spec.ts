import { expect, test, type Page } from 'playwright/test';
import {
  colourAt,
  freeze,
  near,
  openContent,
  rgb,
  start,
  state,
  toPage,
  tuning,
  unfreeze,
  viewToPage,
  waitSteps,
} from './game';

/** Presses and releases Space in the same instant, between two frames. */
const tapSpace = (page: Page) =>
  page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
  });

const poll = <T>(read: () => Promise<T>) => expect.poll(read, { timeout: 15_000 });

test('Space dashes the full distance, even as a tap no frame sees held', async ({ page }) => {
  const errors = await start(page);
  const { player: before, mech } = await state(page);
  const { distance } = mech.dash;

  // No movement key and no pointer yet, so the dash goes toward the starting
  // aim, straight up, where the floor is open.
  await tapSpace(page);
  await poll(async () => (await state(page)).player.y).toBeCloseTo(before.y - distance, 6);
  const after = (await state(page)).player;
  expect(after.x).toBe(before.x);
  expect(after.dashCharge).toBeLessThan(1);

  // It recharges.
  await poll(async () => (await state(page)).player.dashCharge).toBe(1);
  expect(errors).toEqual([]);
});

test('the right button dashes toward the aim over the game only, with no menu', async ({
  page,
}) => {
  const errors = await start(page, '&debug=1');
  const { player: before, mech } = await state(page);
  const { distance } = mech.dash;
  const aim = await toPage(page, before.x + 200, before.y);
  await page.mouse.move(aim.x, aim.y);
  await poll(async () => Math.abs((await state(page)).player.aim)).toBeLessThan(0.01);

  await page.mouse.click(aim.x, aim.y, { button: 'right' });
  await poll(async () => (await state(page)).player.x).toBeCloseTo(before.x + distance, 6);
  const menuBlocked = await page
    .locator('#game canvas')
    .evaluate(
      (canvas) =>
        !canvas.dispatchEvent(
          new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 }),
        ),
    );
  expect(menuBlocked).toBe(true);

  // Once it has recharged, a right click on the debug panel does nothing.
  await poll(async () => (await state(page)).player.dashCharge).toBe(1);
  const ready = (await state(page)).player;
  await page.locator('#debug-panel .status').click({ button: 'right' });
  const later = (await waitSteps(page, 10)).player;
  expect(later.x).toBe(ready.x);
  expect(later.dashCharge).toBe(1);
  expect(errors).toEqual([]);
});

test('the hitbox is a white dot on top of the mech, and the HUD shows the dash', async ({
  page,
}) => {
  const errors = await start(page, '&debug=1');
  // A long cooldown, so the bar can be seen recharging, and a long
  // invulnerability, so the window is still open when the dash has ended.
  await openContent(page, 'parts.json');
  await page.getByLabel('biped-legs.dash.cooldownMs').fill('3000');
  await page.getByLabel('biped-legs.dash.invulnMs').fill('1000');

  // The cockpit dot, over the mech's body.
  const { player } = await state(page);
  expect(near(await colourAt(page, await toPage(page, player.x, player.y)), [255, 255, 255])).toBe(
    true,
  );
  const body = rgb(tuning.mech.bodyColor);
  expect(near(await colourAt(page, await toPage(page, player.x - 9, player.y)), body)).toBe(true);

  // The dash bar, bottom left, starts full and ready.
  const { hud } = tuning;
  const barY = tuning.view.height - hud.margin - hud.dashHeight / 2;
  const bar = async (share: number) =>
    colourAt(page, await viewToPage(page, hud.margin + hud.dashWidth * share, barY));
  expect(near(await bar(0.9), rgb(hud.dashReadyColor))).toBe(true);

  // After a dash the mech fades while it cannot be hit, and the bar empties
  // and refills in another colour.
  await tapSpace(page);
  await poll(async () => (await state(page)).player.dashCharge).toBeLessThan(1);
  await poll(async () => (await state(page)).player.dashing).toBe(false);
  await freeze(page);
  const dashed = (await state(page)).player;
  expect(dashed.invulnerable).toBe(true);
  expect(near(await colourAt(page, await toPage(page, dashed.x - 9, dashed.y)), body)).toBe(false);
  await unfreeze(page);

  await poll(async () => (await state(page)).player.dashCharge).toBeGreaterThan(0.3);
  // Held still, as the bar would otherwise fill past 0.9 during slow screenshots.
  await freeze(page);
  expect((await state(page)).player.dashCharge).toBeLessThan(0.9);
  expect(near(await bar(0.1), rgb(hud.dashChargingColor))).toBe(true);
  expect(near(await bar(0.9), rgb(hud.trackColor))).toBe(true);
  await unfreeze(page);
  expect(errors).toEqual([]);
});
