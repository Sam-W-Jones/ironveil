import { expect, test, type Page, type Route } from 'playwright/test';
import { untilMenu } from './menus';

// The page shows the game's name on its own, before any script has come, and gives way to the
// title in the same place. Each test holds the scripts back with page.route, and lets go.

const SCRIPTS = '**/assets/*.js';
type Box = { x: number; y: number; width: number; height: number };

/** Holds every script until `release` is called. */
function holdScripts(page: Page): Promise<() => void> {
  let release = (): void => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  const held: Route[] = [];
  return page
    .route(SCRIPTS, async (route) => {
      held.push(route);
      await gate;
      await route.continue();
    })
    .then(() => release);
}

const headingBox = (page: Page, selector: string): Promise<Box> =>
  page.evaluate((from) => {
    const { x, y, width, height } = document.querySelector(from)!.getBoundingClientRect();
    return { x, y, width, height };
  }, selector);

function expectSame(box: Box, other: Box): void {
  for (const key of ['x', 'y', 'width', 'height'] as const) {
    expect(Math.abs(box[key] - other[key]), key).toBeLessThanOrEqual(1.5);
  }
}

for (const size of [
  { width: 1280, height: 720 },
  { width: 800, height: 600 },
]) {
  test(`the name is up before the scripts, and the title keeps its place (${size.width}x${size.height})`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    const release = await holdScripts(page);
    await page.goto('./', { waitUntil: 'commit' });

    const cover = page.locator('#boot .menu-heading');
    await expect(cover).toBeVisible();
    await expect(cover).toHaveText('IRONVEIL');
    // The page's own font, ready without a script.
    const montserrat = await page.evaluate(() => document.fonts.check('300 16px Montserrat'));
    expect(montserrat).toBe(true);
    expect(await page.evaluate(() => !!window.ironveil)).toBe(false);
    const before = await headingBox(page, '#boot .menu-heading');

    release();
    await untilMenu(page, 'title');
    await expect(page.locator('#boot')).toHaveCount(0);
    const after = await headingBox(page, '.menu-title .menu-heading');
    expectSame(before, after);

    // A saved run adds a line to the list, which must not move the name.
    await page.evaluate(() => {
      const list = document.querySelector('.menu-title .menu-list')!;
      list.prepend(list.firstElementChild!.cloneNode(true));
    });
    expectSame(after, await headingBox(page, '.menu-title .menu-heading'));
  });
}

test('both libraries have files of their own, asked for at once with the fonts', async ({
  page,
}) => {
  const requested: string[] = [];
  page.on('request', (request) => requested.push(new URL(request.url()).pathname));
  await page.goto('./');
  await untilMenu(page, 'title');
  const named = (pattern: RegExp): string[] => requested.filter((path) => pattern.test(path));
  expect(named(/\/assets\/phaser-[\w-]+\.js$/)).toHaveLength(1);
  expect(named(/\/assets\/three-[\w-]+\.js$/)).toHaveLength(1);
  expect(named(/\/assets\/index-[\w-]+\.js$/)).toHaveLength(1);
  // Asked for once each: the preload is the request the page's own use of the font joins.
  expect(named(/\.woff2$/)).toHaveLength(2);

  const links = await page.evaluate(() => ({
    scripts: [...document.querySelectorAll('link[rel=modulepreload]')].map((link) =>
      link.getAttribute('href'),
    ),
    fonts: [...document.querySelectorAll('link[rel=preload][as=font]')].map((link) => ({
      href: link.getAttribute('href'),
      type: link.getAttribute('type'),
      crossorigin: link.hasAttribute('crossorigin'),
    })),
  }));
  expect(links.scripts.some((href) => /phaser-/.test(href ?? ''))).toBe(true);
  expect(links.scripts.some((href) => /three-/.test(href ?? ''))).toBe(true);
  expect(links.fonts).toHaveLength(2);
  for (const font of links.fonts) {
    expect(font.type).toBe('font/woff2');
    expect(font.crossorigin).toBe(true);
    expect(requested.some((path) => path.endsWith(font.href!.replace('./', '/')))).toBe(true);
  }
});

test('reduced motion takes the cover off at once, and a run from the address does the same', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const release = await holdScripts(page);
  await page.goto('./?seed=7&mode=sandbox', { waitUntil: 'commit' });
  await expect(page.locator('#boot .menu-heading')).toBeVisible();
  const duration = await page.evaluate(
    () => getComputedStyle(document.getElementById('boot')!).transitionDuration,
  );
  expect(duration).toBe('0s');
  release();
  await expect
    .poll(() => page.evaluate(() => window.ironveil?.state()?.tick ?? 0), { timeout: 60_000 })
    .toBeGreaterThan(2);
  await expect(page.locator('#boot')).toHaveCount(0);
});

for (const file of ['index', 'phaser', 'three']) {
  test(`a script (${file}) that does not come leaves a plain sentence`, async ({ page }) => {
    await page.route(`**/assets/${file}-*.js`, (route) => route.abort());
    await page.goto('./');
    const note = page.locator('#boot-note');
    await expect(note).toBeVisible();
    await expect(note).toContainText('could not be loaded');
    await expect(page.locator('#boot .menu-heading')).toBeVisible();
  });
}
