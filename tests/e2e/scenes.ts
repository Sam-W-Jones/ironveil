import { expect, type Page } from 'playwright/test';
import type { TestState } from '../../src/game/testHook';

/** Shared by the browser tests of the cutscenes: what plays, and what lies over the picture. */

export const scene = async (page: Page): Promise<TestState['cutscene'] | undefined> =>
  page.evaluate(() => window.ironveil?.state()?.cutscene);

/** Waits until this scene plays, or with null, until none does. */
export const playing = (page: Page, id: string | null, timeout?: number): Promise<void> =>
  expect.poll(async () => (await scene(page))?.playing, { timeout }).toBe(id);

export const share = async (page: Page): Promise<number> => (await scene(page))?.share ?? 0;

/** Waits until the scene that plays would take a press. Its clock is its own: on a slow machine it runs behind yours. */
export const listening = (page: Page, timeout?: number): Promise<void> =>
  expect.poll(async () => (await scene(page))?.deaf, { timeout }).toBe(false);

export const over = (page: Page) => page.locator('#scene');

/** How much of the bullets and the HUD is shown. */
export const hudShown = (page: Page): Promise<number> =>
  page.locator('#game').evaluate((layer) => Number(getComputedStyle(layer).opacity));

/** Opens a page of the game with its cutscenes, waits for the landing it begins with, and collects any errors. */
export async function openScenes(page: Page, query: string, landing: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`uncaught: ${error.message}`));
  await page.goto(`./?${query}&landing=${landing}`);
  await playing(page, landing);
  return errors;
}
