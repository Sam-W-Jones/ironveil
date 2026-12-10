import { expect, test, type Locator, type Page } from 'playwright/test';
import { freeze } from './game';

type Screenshot = Awaited<ReturnType<Locator['screenshot']>>;

const SEED = 7;

/** Collects console errors and uncaught exceptions from the page. */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`uncaught: ${error.message}`));
  return errors;
}

async function openWithPanel(page: Page) {
  await page.goto(`./?seed=${SEED}&debug=1`);
  const panel = page.getByRole('complementary', { name: 'Debug panel' });
  await expect(panel).toBeVisible();
  return panel;
}

/** Waits until the browser has drawn two more frames. */
async function nextFrames(page: Page): Promise<void> {
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  );
}

/**
 * A screenshot of the canvas once it has stopped changing, for example after
 * the panel resized it. The wait is long because software drawing on a busy
 * test machine can take a second per screenshot.
 */
async function settledShot(page: Page): Promise<Screenshot> {
  const canvas = page.locator('#game canvas');
  let last = await canvas.screenshot();
  await expect
    .poll(
      async () => {
        const next = await canvas.screenshot();
        const same = next.equals(last);
        last = next;
        return same;
      },
      { timeout: 20_000 },
    )
    .toBe(true);
  return last;
}

/** Where the game has cover block `index` now, from the test hook. */
const liveCoverX = (page: Page, index: number) =>
  page.evaluate((i) => window.ironveil?.state()?.cover[i]?.x, index);

async function canvasWidth(page: Page): Promise<number> {
  const box = await page.locator('#game canvas').boundingBox();
  return box?.width ?? 0;
}

interface Copied {
  tuning: unknown;
  content: {
    'room.json'?: { cover: { x: number }[] };
    'patterns.json'?: { id: string; volleys: number; volleyIntervalMs: number }[];
  };
}

test('the debug panel shows status, edits values and copies the changes', async ({ page }) => {
  const errors = watchErrors(page);
  const panel = await openWithPanel(page);
  const status = panel.locator('.status');
  await expect(status).toContainText(`seed ${SEED}`);
  await expect(status).toContainText(/\d+ fps · \w+/);

  // The canvas gives up room for the panel, and takes it back when the panel
  // closes, without waiting for Phaser's own resize check.
  await expect.poll(() => canvasWidth(page)).toBeGreaterThan(0);
  const openWidth = await canvasWidth(page);
  await page.keyboard.press('Backquote');
  await expect(panel).toBeHidden();
  await expect.poll(() => canvasWidth(page)).toBeGreaterThan(openWidth);
  await page.keyboard.press('Backquote');
  await expect(panel).toBeVisible();
  await expect.poll(() => canvasWidth(page)).toBe(openWidth);

  // A tuning slider: the readout follows, the row is marked as changed, and
  // the game draws the room again. Husks arrive 1.5 s into the game and
  // never stand still, and on a slow machine this point can come later, so
  // the game is frozen first: then only the panel's edits change the picture.
  const canvas = page.locator('#game canvas');
  await freeze(page);
  const before = await settledShot(page);
  const grid = panel.getByLabel('room.gridSpacing');
  const gridRow = panel.locator('.row', { has: page.getByLabel('room.gridSpacing') });
  await grid.fill('32');
  await expect(gridRow).toHaveClass(/\bchanged\b/);
  await expect(gridRow).toContainText('32 px');
  await expect
    .poll(async () => (await canvas.screenshot()).equals(before), { timeout: 20_000 })
    .toBe(false);

  // A content number: the schema refuses cover inside the wall, and the game
  // never uses the refused value. Then it accepts a move that stays inside,
  // and the game rebuilds the room with it.
  await panel.getByText('room.json', { exact: true }).click();
  const coverX = panel.getByLabel('test-room.cover.2.x');
  const coverRow = panel.locator('.row', { has: page.getByLabel('test-room.cover.2.x') });
  const copy = panel.getByRole('button', { name: 'Copy changes' });
  const output = panel.getByLabel('Changes');
  const copied = async (): Promise<Copied> => {
    await copy.click();
    return JSON.parse(await output.inputValue()) as Copied;
  };
  await coverX.fill('5');
  await expect(coverRow).toHaveClass(/\binvalid\b/);
  expect((await copied()).content).toEqual({});
  expect(await liveCoverX(page, 2)).toBe(608);
  await coverX.fill('560');
  await expect(coverRow).not.toHaveClass(/\binvalid\b/);
  await expect(coverRow).toHaveClass(/\bchanged\b/);
  expect(await liveCoverX(page, 2)).toBe(560);

  // Copy puts every change in the box, as JSON to paste back.
  const changes = await copied();
  await expect(output).toBeVisible();
  expect(changes.tuning).toEqual({ room: { gridSpacing: 32 } });
  expect(changes.content['room.json']?.cover[2]?.x).toBe(560);

  // Reset puts everything back.
  await panel.getByRole('button', { name: 'Reset all' }).click();
  await expect(output).toBeHidden();
  await expect(panel.locator('.row.changed')).toHaveCount(0);
  await expect(panel.getByLabel('room.gridSpacing')).toHaveValue('64');

  expect(errors).toEqual([]);
});

test('a refused content value applies once the value it depends on allows it', async ({ page }) => {
  const errors = watchErrors(page);
  const panel = await openWithPanel(page);
  await panel.getByText('patterns.json', { exact: true }).click();
  const interval = panel.getByLabel('husk-burst.volleyIntervalMs');
  const intervalRow = panel.locator('.row', {
    has: page.getByLabel('husk-burst.volleyIntervalMs'),
  });

  // Three volleys cannot share one moment, so an interval of 0 is refused...
  await interval.fill('0');
  await expect(intervalRow).toHaveClass(/\binvalid\b/);
  // ...until there is only one volley.
  await panel.getByLabel('husk-burst.volleys').fill('1');
  await expect(intervalRow).not.toHaveClass(/\binvalid\b/);
  await expect(intervalRow).toHaveClass(/\bchanged\b/);

  await panel.getByRole('button', { name: 'Copy changes' }).click();
  const copied = JSON.parse(await panel.getByLabel('Changes').inputValue()) as Copied;
  const burst = copied.content['patterns.json']?.find((p) => p.id === 'husk-burst');
  expect(burst).toMatchObject({ volleys: 1, volleyIntervalMs: 0 });
  expect(errors).toEqual([]);
});

test('the panel keeps its keys, clicks and wheel from the game', async ({ page }) => {
  const errors = watchErrors(page);
  const panel = await openWithPanel(page);
  // Phaser listens for keys and mouse presses on the window, as these do.
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    window.addEventListener('keydown', (e) => seen.push(`keydown ${e.code}`));
    window.addEventListener('keyup', (e) => seen.push(`keyup ${e.code}`));
    window.addEventListener('mousedown', () => seen.push('mousedown'));
  });
  const seen = () => page.evaluate(() => (window as unknown as { seen: string[] }).seen.splice(0));

  // Arrow keys move a focused slider, and the game never sees them go down.
  // Their release still reaches it, so it never thinks a key is held.
  const grid = panel.getByLabel('room.gridSpacing');
  await grid.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(grid).toHaveValue('56');
  expect(await seen()).toEqual(['keyup ArrowLeft']);

  // A click in the panel stays there; a click on the game takes focus back.
  await panel.locator('.status').click();
  expect(await seen()).toEqual([]);
  await grid.focus();
  await page.locator('#game canvas').click();
  await expect(grid).not.toBeFocused();

  // The wheel over a focused number box scrolls the panel, not the value.
  await panel.getByText('room.json', { exact: true }).click();
  const coverX = panel.getByLabel('test-room.cover.2.x');
  await coverX.click();
  await page.mouse.wheel(0, -120);
  await nextFrames(page);
  await expect(coverX).toHaveValue('608');
  await expect(coverX).not.toBeFocused();

  // On layouts where the toggle key types a digit, a number box gets the
  // digit and the panel stays open. Any other character still closes it.
  const pressToggleKey = (key: string) =>
    coverX.evaluate((box, key) => {
      const event = new KeyboardEvent('keydown', {
        code: 'Backquote',
        key,
        bubbles: true,
        cancelable: true,
      });
      box.dispatchEvent(event);
      return event.defaultPrevented;
    }, key);
  await coverX.focus();
  expect(await pressToggleKey('0')).toBe(false);
  await expect(panel).toBeVisible();
  expect(await pressToggleKey('§')).toBe(true);
  await expect(panel).toBeHidden();

  expect(errors).toEqual([]);
});

test('the debug panel starts closed without ?debug=1 and opens with `', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto(`./?seed=${SEED}`);
  const panel = page.getByRole('complementary', { name: 'Debug panel' });
  await expect(page.locator('#game canvas')).toBeVisible();
  await expect(panel).toBeHidden();
  await page.keyboard.press('Backquote');
  await expect(panel).toBeVisible();
  await expect(panel.locator('.status')).toContainText(`seed ${SEED}`);
  expect(errors).toEqual([]);
});
