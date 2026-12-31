import { expect, test, type Page } from 'playwright/test';
import { freeze, state, unfreeze, waitSteps } from './game';
import { choose, openTitle, PAD, plugIn, tap, untilMenu } from './menus';
import { goTo } from './run';
import { hudShown, openScenes, over, playing, scene, share } from './scenes';

/** The cutscenes in a real page (plan, Phase 11): the player, and the landings. */

/** Opens a run whose first landing plays, and waits until it does. */
const openLanding = (page: Page, landing = 'hard-drop'): Promise<string[]> =>
  openScenes(page, 'seed=7', landing);

/** Takes the graphics away from the 3D picture, as a browser may at any time, or gives them back. */
const graphics = (page: Page, on: boolean): Promise<void> =>
  page.locator('#stage canvas').evaluate((canvas: HTMLCanvasElement, on) => {
    const kept = window as Window & { lost?: WEBGL_lose_context | null };
    kept.lost ??= canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context');
    if (on) kept.lost?.restoreContext();
    else kept.lost?.loseContext();
  }, on);

test('a landing plays as a run begins, holds the world, and hands it back as it was', async ({
  page,
}) => {
  const errors = await openLanding(page);
  const before = await state(page);
  expect(before.tick).toBe(0);
  await expect(over(page)).toBeVisible();
  expect(await hudShown(page)).toBe(0);
  await expect.poll(() => share(page)).toBeGreaterThan(0.1);
  // It brings the mech in from somewhere else, but only in the picture.
  const during = await state(page);
  expect(during).toMatchObject({ tick: 0, player: before.player, run: before.run });

  await playing(page, null);
  const { player, picture, cutscene, enemies } = await waitSteps(page, 5);
  expect(cutscene).toMatchObject({ played: 1, skipped: 0, words: '' });
  await expect(over(page)).toBeHidden();
  expect(await hudShown(page)).toBe(1);
  expect(enemies).toEqual([]);
  expect([player.x, player.y]).toEqual([before.player.x, before.player.y]);
  expect(picture.fight.mech).toMatchObject({ x: player.x, y: player.y, visible: true });
  expect(errors).toEqual([]);
});

test('any key ends it, and does nothing else however long it is held', async ({ page }) => {
  const errors = await openLanding(page);
  await expect(over(page)).toContainText('Any key or button skips');
  // The key that dashes. Playwright repeats a key that is pressed again while it is down.
  await page.keyboard.down('Space');
  await playing(page, null);
  await page.keyboard.down('Space');
  await page.keyboard.down('Space');
  const { player, cutscene } = await waitSteps(page, 15);
  expect(cutscene).toMatchObject({ played: 1, skipped: 1 });
  expect(player.dashCharge).toBe(1);
  await page.keyboard.up('Space');
  // Let go and pressed again, it is itself.
  await page.keyboard.press('Space');
  await expect.poll(async () => (await state(page)).player.dashCharge).toBeLessThan(1);

  // The next one has no line about it, and Esc opens no menu with the press that ends it.
  await page.goto('./?seed=8&landing=burn');
  await playing(page, 'burn');
  expect((await scene(page))?.words).toBe('');
  await page.keyboard.press('Escape');
  await playing(page, null);
  await waitSteps(page, 5);
  expect((await state(page)).menu).toBeNull();
  await page.keyboard.press('Escape');
  await untilMenu(page, 'pause');
  expect(errors).toEqual([]);
});

test('a mouse button ends it and fires no shot, held or let go', async ({ page }) => {
  await openLanding(page, 'skid');
  await page.mouse.move(400, 300);
  await page.mouse.down();
  await playing(page, null);
  expect((await waitSteps(page, 15)).bullets.player).toBe(0);
  await page.mouse.up();
  expect((await waitSteps(page, 5)).bullets.player).toBe(0);
  await page.mouse.down();
  await expect.poll(async () => (await state(page)).bullets.player).toBeGreaterThan(0);
  await page.mouse.up();
});

test('after a click that ends it the menus take the keys at once', async ({ page }) => {
  await openLanding(page, 'skid');
  await page.mouse.click(400, 300);
  await playing(page, null);
  await waitSteps(page, 5);
  await page.keyboard.press('Escape');
  await untilMenu(page, 'pause');
  await expect(page.getByRole('button', { name: 'Resume' })).toBeFocused();
  await page.keyboard.press('Enter');
  await untilMenu(page, null);
});

test('a controller button ends it and opens no menu', async ({ page }) => {
  await plugIn(page);
  await openLanding(page, 'pod');
  await tap(page, PAD.start);
  await playing(page, null);
  await waitSteps(page, 5);
  expect(await state(page)).toMatchObject({ menu: null, cutscene: { skipped: 1 } });
  await tap(page, PAD.start);
  await untilMenu(page, 'pause');
});

test('it waits with the window, and lives through a resize and lost graphics', async ({ page }) => {
  const errors = await openLanding(page, 'roll');
  await freeze(page);
  const at = await share(page);
  await page.waitForTimeout(700);
  expect(await share(page)).toBe(at);
  await page.setViewportSize({ width: 900, height: 700 });
  await unfreeze(page);
  await expect.poll(() => share(page)).toBeGreaterThan(at);
  const [shown, canvas] = [
    await over(page).boundingBox(),
    await page.locator('#game canvas').boundingBox(),
  ];
  expect(shown!.width).toBeCloseTo(canvas!.width, 0);
  expect(shown!.y).toBeCloseTo(canvas!.y, 0);
  await graphics(page, false);
  await page.waitForTimeout(300);
  await graphics(page, true);
  await playing(page, null);
  expect((await waitSteps(page, 5)).picture.calls).toBeGreaterThan(10);
  expect(errors.filter((error) => !/context lost/i.test(error))).toEqual([]);
});

test('there is one in each sector, never the one before, and none in other rooms', async ({
  page,
}) => {
  await page.goto('./?seed=7&debug=1');
  const seen: string[] = [];
  const skip = async (): Promise<void> => {
    await expect.poll(async () => (await scene(page))?.playing ?? null).not.toBeNull();
    seen.push((await scene(page))!.playing!);
    await page.locator('#stage').click({ force: true });
    await playing(page, null);
  };
  await skip();
  await goTo(page, 0, 'fight');
  expect((await waitSteps(page, 5)).cutscene.played).toBe(1);
  // Nor in the first room again, when you come back to it.
  await goTo(page, 0, 'start');
  expect((await waitSteps(page, 5)).cutscene.played).toBe(1);
  await goTo(page, 1, 'start');
  await skip();
  await goTo(page, 2, 'start');
  await skip();
  expect(new Set(seen).size).toBe(3);
  // A run always begins with the same one, and one too much like it does not come after it.
  expect(seen[0]).toBe('first-landing');
  expect(seen[1]).not.toBe('hard-drop');
  // The browser remembers them, beside the settings.
  const kept = await page.evaluate(
    () =>
      (JSON.parse(localStorage.getItem('ironveil.save')!) as { settings: { landings: string[] } })
        .settings.landings,
  );
  expect(kept).toEqual(seen);
});

test('a run begun from the title has one, and one taken up again has none', async ({ page }) => {
  await openTitle(page, '?scenes=1');
  expect((await scene(page))!.playing).toBeNull();
  await choose(page, 'New run');
  await choose(page, 'Standard');
  await playing(page, 'first-landing');
  await page.keyboard.press('KeyG');
  await waitSteps(page, 10);
  await page.keyboard.press('Escape');
  await untilMenu(page, 'pause');
  await choose(page, 'Leave to the title');
  await untilMenu(page, 'title');
  await choose(page, 'Continue');
  await untilMenu(page, null);
  expect((await waitSteps(page, 5)).cutscene).toMatchObject({ playing: null, played: 1 });
});

test('the setting stops them', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem('ironveil.save', JSON.stringify({ settings: { cutscenes: false } })),
  );
  await page.goto('./?seed=7');
  await expect.poll(async () => (await scene(page)) !== undefined).toBe(true);
  expect((await waitSteps(page, 5)).cutscene).toMatchObject({ playing: null, played: 0 });
});
