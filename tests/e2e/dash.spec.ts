import { expect, test, type Page } from 'playwright/test';
import { start, state, toPage, tuning, viewToPage, waitSteps } from './game';

const { distance } = tuning.dash;

/** The colour of one pixel on the page, as [r, g, b]. */
async function colourAt(page: Page, point: { x: number; y: number }): Promise<number[]> {
  const clip = { x: Math.round(point.x), y: Math.round(point.y), width: 1, height: 1 };
  const png = (await page.screenshot({ clip })).toString('base64');
  return page.evaluate(async (png) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('no 2D canvas');
    context.drawImage(image, 0, 0);
    return Array.from(context.getImageData(0, 0, 1, 1).data.slice(0, 3));
  }, png);
}

/** '#rrggbb' as [r, g, b]. */
const rgb = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Whether two colours match, give or take a few levels for rounding. */
const near = (a: number[], b: number[]): boolean =>
  a.every((value, i) => Math.abs(value - (b[i] ?? -99)) <= 3);

/** Presses and releases Space in the same instant, between two frames. */
const tapSpace = (page: Page) =>
  page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
  });

const poll = <T>(read: () => Promise<T>) => expect.poll(read, { timeout: 15_000 });

test('Space dashes the full distance, even as a tap no frame sees held', async ({ page }) => {
  const errors = await start(page);
  const before = (await state(page)).player;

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
  const before = (await state(page)).player;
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
  // A long cooldown and invulnerability, so the screen holds still long
  // enough to look at.
  await page.getByLabel('dash.cooldownMs').fill('3000');
  await page.getByLabel('dash.invulnMs').fill('1000');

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
  const dashed = (await state(page)).player;
  expect(dashed.invulnerable).toBe(true);
  const faded = await colourAt(page, await toPage(page, dashed.x - 9, dashed.y));
  expect((await state(page)).player.invulnerable, 'still invulnerable when looked at').toBe(true);
  expect(near(faded, body)).toBe(false);

  await poll(async () => (await state(page)).player.dashCharge).toBeGreaterThan(0.3);
  expect(near(await bar(0.1), rgb(hud.dashChargingColor))).toBe(true);
  expect(near(await bar(0.9), rgb(hud.trackColor))).toBe(true);
  expect(errors).toEqual([]);
});
