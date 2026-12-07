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
