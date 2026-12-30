import { expect, type Page } from 'playwright/test';
import { state } from './game';

/** Shared by the browser tests of the menus: opening the title, and a controller that is not there. */

/** Opens the page as someone new to it would, but with no cutscenes unless `query` says, waits for the title, and collects any errors. */
export async function openTitle(page: Page, query = ''): Promise<string[]> {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`uncaught: ${error.message}`));
  const asked = query.includes('scenes=') ? query : query ? `${query}&scenes=0` : '?scenes=0';
  await page.goto(`./${asked}`);
  await untilMenu(page, 'title');
  return errors;
}

/** Waits until this menu is the one on top, or with null, until none is open. */
export const untilMenu = (page: Page, name: string | null): Promise<void> =>
  expect.poll(() => page.evaluate(() => window.ironveil?.state()?.menu)).toBe(name);

/** Presses the entry of the open menu whose words begin with `name`. */
export const choose = (page: Page, name: string | RegExp): Promise<void> =>
  page
    .locator('#menus')
    .getByRole('button', { name: typeof name === 'string' ? new RegExp(`^${name}`) : name })
    .click();

/** An entry of the settings screen, by its name: a switch goes by its words, and the rest by a label. */
export const setting = (page: Page, name: string) => {
  const menus = page.locator('#menus');
  return menus.getByRole('switch', { name: new RegExp(`^${name}`) }).or(menus.getByLabel(name));
};

/** Begins a run with the standard build from the title. */
export async function beginRun(page: Page): Promise<void> {
  await choose(page, 'New run');
  await choose(page, 'Standard');
  await untilMenu(page, null);
  await expect.poll(async () => (await state(page)).tick).toBeGreaterThan(2);
}

/** The buttons of a standard controller, by their place in its list. */
export const PAD = { a: 0, b: 1, x: 2, bumper: 5, select: 8, start: 9, up: 12, down: 13 } as const;
const RIGHT_TRIGGER = 7;

interface FakePad {
  axes: number[];
  buttons: { pressed: boolean; touched: boolean; value: number }[];
}
declare global {
  interface Window {
    fakePad?: FakePad;
    /** How often the game has read the controllers. */
    padReads?: number;
  }
}

/** Gives the page a controller, and a second one that nobody touches if `spare`. Call it before opening the page. */
export const plugIn = (page: Page, spare = false): Promise<unknown> =>
  page.addInitScript((spare) => {
    const buttons = Array.from({ length: 17 }, () => ({
      pressed: false,
      touched: false,
      value: 0,
    }));
    const pad = { axes: [0, 0, 0, 0], buttons };
    window.fakePad = pad;
    const whole = { ...pad, connected: true, mapping: 'standard', id: 'test', index: 0 };
    const other = { ...whole, axes: [0, 0, 0, 0], buttons: buttons.map((it) => ({ ...it })) };
    navigator.getGamepads = () => {
      window.padReads = (window.padReads ?? 0) + 1;
      return [
        window.fakePad ? whole : null,
        spare ? { ...other, index: 1 } : null,
      ] as (Gamepad | null)[];
    };
  }, spare);

/** Pulls the controller out. The spare one stays. */
export const unplug = (page: Page): Promise<void> =>
  page.evaluate(() => {
    window.fakePad = undefined;
  });

/** Holds a button down, or lets it go. */
export const hold = (page: Page, button: number, on: boolean): Promise<void> =>
  page.evaluate(
    ([button, on]) => {
      window.fakePad!.buttons[button]! = { pressed: on, touched: on, value: on ? 1 : 0 };
    },
    [button, on] as const,
  );

/**
 * Presses and lets go of a button, each for just as long as the game takes to
 * read it. A few frames more, on a slow page, would count as holding it.
 */
export const tap = (page: Page, button: number): Promise<void> =>
  page.evaluate(async (button) => {
    const put = (on: boolean): Promise<void> => {
      window.fakePad!.buttons[button]! = { pressed: on, touched: on, value: on ? 1 : 0 };
      const before = window.padReads ?? 0;
      return new Promise((done) => {
        const look = (): void => {
          if ((window.padReads ?? 0) > before) done();
          else requestAnimationFrame(look);
        };
        look();
      });
    };
    await put(true);
    await put(false);
  }, button);

/** Pushes the sticks: the left one, then the right one. Each goes from -1 to 1, right and down. */
export const push = (page: Page, left: [number, number], right: [number, number]): Promise<void> =>
  page.evaluate(
    (axes) => {
      axes.forEach((value, i) => (window.fakePad!.axes[i] = value));
    },
    [...left, ...right],
  );

/** Pulls the right trigger, or lets it go. */
export const trigger = (page: Page, on: boolean): Promise<void> => hold(page, RIGHT_TRIGGER, on);
