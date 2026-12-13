import { expect, type Page } from 'playwright/test';
import { defaultTuning } from '../../src/config/tuning';
import type { TestState } from '../../src/game/testHook';

/** Shared by the browser tests: reading the game through its test hook, and driving it. */

/** The values in tuning.ts, which the game starts with. */
export const tuning = defaultTuning();

export const state = (page: Page): Promise<TestState> =>
  page.evaluate(() => {
    const now = window.ironveil?.state();
    if (!now) throw new Error('the game has not started');
    return now;
  });

/** Waits until the simulation has run this many more steps. */
export async function waitSteps(page: Page, steps: number): Promise<TestState> {
  const target = (await state(page)).tick + steps;
  // Long, because a busy test machine drawing in software can run slowly.
  await expect
    .poll(async () => (await state(page)).tick, { timeout: 15_000 })
    .toBeGreaterThanOrEqual(target);
  return state(page);
}

/** Sends key events for several keys in the same instant, between two frames. */
export async function sendKeys(
  page: Page,
  type: 'keydown' | 'keyup',
  codes: string[],
): Promise<void> {
  await page.evaluate(
    ({ type, codes }) => {
      for (const code of codes) window.dispatchEvent(new KeyboardEvent(type, { code }));
    },
    { type, codes },
  );
}

/** The page position of a point in the game's view (the HUD's coordinates). */
export async function viewToPage(page: Page, x: number, y: number) {
  const box = await page.locator('#game canvas').boundingBox();
  if (!box) throw new Error('no canvas');
  return {
    x: box.x + (x * box.width) / tuning.view.width,
    y: box.y + (y * box.height) / tuning.view.height,
  };
}

/** The page position of a point in the room, as the camera now shows it. */
export async function toPage(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  const { camera } = await state(page);
  return viewToPage(page, x - camera.scrollX, y - camera.scrollY);
}

/**
 * Holds the game still, as when its window goes into the background: it stops
 * stepping, so the state and what is on screen stay put until unfreeze.
 * Checks that look at the screen at a given moment use it, because a
 * screenshot can take longer than the moment lasts on a slow machine.
 */
export const freeze = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('blur')));
export const unfreeze = (page: Page) =>
  page.evaluate(() => window.dispatchEvent(new Event('focus')));

/**
 * Keeps enemies out of the room, for tests that need it to themselves. It
 * needs the debug panel (&debug=1), and freezes the game while it sets the
 * count, so none can arrive first.
 */
export async function quietRoom(page: Page): Promise<void> {
  await freeze(page);
  await page.getByLabel('enemies.count').fill('0');
  expect((await state(page)).enemies).toEqual([]);
  await unfreeze(page);
}

/**
 * Opens one content file's section of the debug panel, so its number boxes
 * can be filled. It leaves the mouse where it is: over the panel, the camera
 * would lean toward it.
 */
export async function openContent(page: Page, file: string): Promise<void> {
  await page
    .locator('#debug-panel details', { has: page.getByText(file, { exact: true }) })
    .evaluate((details: HTMLDetailsElement) => (details.open = true));
}

/** Opens the game with seed 1, waits for it to run, and collects any errors. */
export async function start(page: Page, query = ''): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`uncaught: ${error.message}`));
  await page.goto(`./?seed=1${query}`);
  await expect
    .poll(() => page.evaluate(() => window.ironveil?.state()?.tick ?? 0))
    .toBeGreaterThan(0);
  return errors;
}

/** The colour of one pixel on the page, as [r, g, b]. */
export async function colourAt(page: Page, point: { x: number; y: number }): Promise<number[]> {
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
export const rgb = (hex: string): number[] =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Whether two colours match, give or take a few levels for rounding. */
export const near = (a: number[], b: number[]): boolean =>
  a.every((value, i) => Math.abs(value - (b[i] ?? -99)) <= 3);

const gap = (a: number[], b: number[]): number =>
  Math.hypot(...a.map((value, i) => value - (b[i] ?? 0)));

/** Whether `colour` is closer to `a` than to `b`, for colours that blend or fade. */
export const nearer = (colour: number[], a: number[], b: number[]): boolean =>
  gap(colour, a) < gap(colour, b);

/** The colour in the middle of the HUD's slot mark i, in the row above the pips, in slot order. */
export async function slotMarkAt(page: Page, i: number): Promise<number[]> {
  const look = tuning.hud;
  const pipTop =
    tuning.view.height -
    look.margin -
    look.dashHeight -
    look.barGap -
    look.heatHeight -
    look.barGap -
    look.pipSize;
  const y = pipTop - look.barGap - look.slotSize / 2;
  const x = look.margin + i * (look.slotSize + look.slotGap) + look.slotSize / 2;
  return colourAt(page, await viewToPage(page, x, y));
}

/** Clicks once to fire to the right of the mech, and says how many bullets that made. */
export async function oneShot(page: Page): Promise<number> {
  // Once the last shot's bullets are gone, so none leave while counting.
  await expect.poll(async () => (await state(page)).bullets.player).toBe(0);
  const { player } = await state(page);
  const aim = await toPage(page, player.x + 200, player.y);
  await page.mouse.move(aim.x, aim.y);
  await page.mouse.down();
  await page.mouse.up();
  return (await waitSteps(page, 6)).bullets.player;
}
