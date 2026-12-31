import { expect, type Page } from 'playwright/test';
import { defaultTuning } from '../../src/config/tuning';
import { barX, hudRows, markX, pipSpan, rowY, type HudRow } from '../../src/game/hudLayout';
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
  // Long, because a frame runs only a few steps, and a busy test machine
  // drawing in software may give few frames a second.
  await expect
    .poll(async () => (await state(page)).tick, { timeout: 60_000 + steps * 300 })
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

/** Opens the sandbox with seed 1, waits for it to run, and collects any errors. */
export const start = (page: Page, query = ''): Promise<string[]> =>
  open(page, `seed=1&mode=sandbox${query}`);

/** Opens a page of the game with no cutscenes, unless `query` says, waits for it to run, and collects any errors. */
export async function open(page: Page, query: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`uncaught: ${error.message}`));
  await page.goto(`./?${query.includes('scenes=') ? query : `${query}&scenes=0`}`);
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

/**
 * The colour of the HUD at a point in the view, on the whole page pixel that
 * holds it. Its bars are thin, and a pixel that only half covers one shows a
 * blend, so a point is never rounded to the next pixel over.
 */
export async function hudPixel(page: Page, x: number, y: number): Promise<number[]> {
  const at = await viewToPage(page, x, y);
  return colourAt(page, { x: Math.floor(at.x), y: Math.floor(at.y) });
}

/** The HUD's rows now: one for Q only with a back part fitted, and one for the guard only with a melee arm. */
async function rowsNow(page: Page) {
  const { ability, guard } = await state(page);
  return hudRows(ability !== null, guard.most > 0);
}

/**
 * The colour of a HUD bar `share` of the way along it, from 0 to 1, in the
 * middle of its height. At a scale that is not whole, the thin bars blur at
 * their edges, so tests that read them open the debug panel and call
 * thickBars first.
 */
export async function hudColour(page: Page, row: HudRow, share: number): Promise<number[]> {
  const rows = await rowsNow(page);
  const x = barX(tuning) + tuning.hud.barWidth * share;
  return hudPixel(page, x, rowY(tuning, rows, row));
}

/** The colour in the middle of armour pip i, counted from the left. */
export async function pipColour(page: Page, i: number): Promise<number[]> {
  const rows = await rowsNow(page);
  const { x, width } = pipSpan(tuning, i, (await state(page)).mech.armour.pips);
  return hudPixel(page, x + width / 2, rowY(tuning, rows, 'ARMOUR'));
}

/** The colour in the middle of the HUD's slot mark i, in slot order. */
export async function slotMarkAt(page: Page, i: number): Promise<number[]> {
  const rows = await rowsNow(page);
  const x = markX(tuning, i) + tuning.hud.slotSize / 2;
  return hudPixel(page, x, rowY(tuning, rows, 'PARTS'));
}

/**
 * Makes the HUD's bars and pips tall, through the debug panel, so that a
 * pixel in the middle of one is never a blend with what lies behind. Only
 * how thick they are changes: not where they stand.
 */
export async function thickBars(page: Page): Promise<void> {
  await page.getByLabel('hud.barHeight').fill('8');
  await page.getByLabel('hud.pipHeight').fill('8');
}

/** What the 3D stage shows of the fight, from the test hook. */
export async function fightOf(page: Page) {
  return (await state(page)).picture.fight;
}

/** Clicks once to fire to the right of the mech, and says how many bullets that made. */
export async function oneShot(page: Page): Promise<number> {
  // Once the last shot's bullets are gone, so none leave while counting.
  await expect.poll(async () => (await state(page)).bullets.player).toBe(0);
  const { player } = await state(page);
  const aim = await toPage(page, player.x + 200, player.y);
  await page.mouse.move(aim.x, aim.y);
  // Looks at every frame, since a beam can be gone before a slow machine is asked.
  const watch = await page.evaluateHandle(() => {
    const seen = { bullets: 0, done: false };
    const look = (): void => {
      seen.bullets = Math.max(seen.bullets, window.ironveil?.state()?.bullets.player ?? 0);
      if (!seen.done) requestAnimationFrame(look);
    };
    look();
    return seen;
  });
  await page.mouse.down();
  await page.mouse.up();
  await waitSteps(page, 6);
  return watch.evaluate((seen) => {
    seen.done = true;
    return seen.bullets;
  });
}
