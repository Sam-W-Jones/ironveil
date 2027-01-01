import { expect, test, type Page } from 'playwright/test';
import { state, tuning, waitSteps } from './game';
import { beginRun, choose, openTitle, setting, untilMenu } from './menus';

/** The menus over the real game (plan, Phase 6), worked by mouse and by keys. */

const seedInAddress = (page: Page): string | null => new URL(page.url()).searchParams.get('seed');

test('opens on the title, with nothing begun, and starts a run from it', async ({ page }) => {
  const errors = await openTitle(page);
  await expect(page.getByRole('heading', { name: 'IRONVEIL' })).toBeVisible();
  expect((await state(page)).picture.showing).toBe('title');
  expect((await state(page)).tick).toBe(0);
  expect(seedInAddress(page)).toBeNull();
  // Nothing to continue, on a first visit.
  await expect(page.getByRole('button', { name: /^Continue/ })).toHaveCount(0);

  await choose(page, 'New run');
  // The two others say what opens them, and do nothing.
  const closed = page.getByRole('button', { name: /^Breaker/ });
  await expect(closed).toHaveAttribute('aria-disabled', 'true');
  // It says which boss to beat, and not the name of one nobody has met.
  await expect(closed).toContainText('Beat the second boss to unlock');
  await expect(page.getByRole('button', { name: /^Skimmer/ })).toContainText(
    'Beat the first boss to unlock',
  );
  await closed.click({ force: true });
  await untilMenu(page, 'new');
  await choose(page, 'Standard');
  await untilMenu(page, null);
  const { run, tick, picture } = await waitSteps(page, 10);
  expect(tick).toBeGreaterThan(0);
  expect(picture.showing).toBe('fight');
  expect(seedInAddress(page)).toBe(String(run!.seed));
  expect(errors).toEqual([]);
});

test('takes a typed seed, and refuses what is not one', async ({ page }) => {
  await openTitle(page);
  await choose(page, 'New run');
  await page.getByLabel('Seed').fill('12x');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toContainText('whole number');
  await untilMenu(page, 'new');
  await page.getByLabel('Seed').fill('1234');
  await page.keyboard.press('Enter');
  await untilMenu(page, null);
  expect((await state(page)).run!.seed).toBe(1234);
});

test('pauses, works by keys alone, and goes on from the same step', async ({ page }) => {
  await openTitle(page);
  await beginRun(page);
  await page.keyboard.press('Escape');
  await untilMenu(page, 'pause');
  const { tick } = await state(page);
  await page.waitForTimeout(400);
  expect((await state(page)).tick).toBe(tick);
  // One entry has the focus, and it shows.
  await expect(page.getByRole('button', { name: /^Resume/ })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('button', { name: 'How to play' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('button', { name: 'Settings' })).toBeFocused();
  await page.keyboard.press('Enter');
  await untilMenu(page, 'settings');
  await page.keyboard.press('Escape');
  await untilMenu(page, 'pause');
  // Back where it was opened from.
  await expect(page.getByRole('button', { name: 'Settings' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Codex' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Codex' })).toBeHidden();
  await untilMenu(page, 'pause');
  await page.keyboard.press('Escape');
  await untilMenu(page, null);
  await waitSteps(page, 5);
});

test('ends a run on the second press, and shows what it came to', async ({ page }) => {
  await openTitle(page);
  await beginRun(page);
  await page.keyboard.press('Escape');
  await choose(page, 'End the run');
  await untilMenu(page, 'pause');
  await choose(page, 'Press again');
  const summary = page.getByRole('dialog', { name: 'The end of the run' });
  await expect(summary).toContainText('RUN ENDED');
  // Nothing destroyed a mech you gave up yourself.
  await expect(summary).toContainText(/Damage taken\s*\d+/);
  await expect(summary).toContainText(/Near misses\s*\d+/);
  await expect(summary).not.toContainText('Destroyed by');
  await choose(page, 'Title');
  await untilMenu(page, 'title');
  // It counts as a run, and there is none left to continue.
  await expect(page.locator('#menus')).toContainText('1 run, 0 complete');
  await expect(page.getByRole('button', { name: /^Continue/ })).toHaveCount(0);
});

test('leaves a run for the title, and continues it', async ({ page }) => {
  await openTitle(page);
  await beginRun(page);
  const { seed } = (await waitSteps(page, 30)).run!;
  await page.keyboard.press('Escape');
  await choose(page, 'Leave to the title');
  await untilMenu(page, 'title');
  await choose(page, 'Continue');
  await untilMenu(page, null);
  expect((await waitSteps(page, 5)).run!.seed).toBe(seed);
  // The next visit offers it too.
  await openTitle(page);
  await expect(page.getByRole('button', { name: /^Continue/ })).toContainText('Upper Yards');
});

test('keeps the settings, and works them into the game', async ({ page }) => {
  await openTitle(page, '?debug=1');
  const shown = (name: string) => page.getByLabel(name, { exact: true });
  await expect(shown('camera.shake')).toHaveValue(String(tuning.camera.shake));
  await choose(page, 'Settings');
  // The mouse is shown among the keys, as what cannot be changed.
  const controls = page.getByRole('region', { name: 'Controls' });
  await expect(controls).toContainText('AimMouse · fixed');
  await expect(controls).toContainText('FireLeft mouse button · fixed');
  await expect(controls).toContainText('Dash, alsoRight mouse button · fixed');
  await setting(page, 'Screen shake').click();
  // Text, for the words that come and go: Normal, or about a third larger.
  await setting(page, 'Text').click();
  await setting(page, 'Colours').click();
  await setting(page, 'Speed of enemy bullets').click();
  await setting(page, 'Faint phantoms').click();
  await setting(page, 'Volume').press('ArrowLeft');
  // A key of your own for the dash.
  await setting(page, 'Dash').click();
  await page.keyboard.press('KeyF');
  await expect(setting(page, 'Dash')).toContainText('F');

  await openTitle(page, '?debug=1');
  await expect(shown('camera.shake')).toHaveValue('0');
  await expect(shown('phantoms.plain')).toHaveValue('1');
  await expect(shown('words.scale')).toHaveValue(String(tuning.words.largeScale));
  await expect(shown('enemies.bulletSpeed')).toHaveValue('0.85');
  await expect(shown('bullets.enemyColor')).not.toHaveValue(tuning.bullets.enemyColor);
  await expect(shown('sound.volume')).toHaveValue(String(tuning.sound.volume * 0.9));
  await beginRun(page);
  const dashes = () => page.evaluate(() => window.ironveil!.state()!.player.dashing);
  expect(await dashes()).toBe(false);
  await page.keyboard.down('KeyD');
  await page.keyboard.press('KeyF');
  await expect.poll(dashes).toBe(true);
});

test('starts with less moving where the system asks for that', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openTitle(page);
  await choose(page, 'Settings');
  await expect(setting(page, 'Screen shake')).toHaveAttribute('aria-checked', 'false');
  await expect(setting(page, 'Flashes')).toHaveAttribute('aria-checked', 'false');
});

/** The How to play page, opened from the title. */
async function openHow(page: Page): Promise<void> {
  await choose(page, 'How to play');
  await untilMenu(page, 'how');
}

test('how to play: reached from the title and the pause menu, by mouse and by keys', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const errors = await openTitle(page);
  const how = page.getByRole('dialog', { name: 'HOW TO PLAY' });
  // By keys: down from New run, Enter, Esc, and the focus is back where it was.
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('button', { name: /^How to play/ })).toBeFocused();
  await page.keyboard.press('Enter');
  await untilMenu(page, 'how');
  // One thing has the focus, and it is the way back.
  const back = how.getByRole('button', { name: /^Back/ });
  await expect(back).toBeFocused();
  await expect(how.getByRole('button')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await untilMenu(page, 'title');
  await expect(page.getByRole('button', { name: /^How to play/ })).toBeFocused();

  // By mouse, and the whole page is in the window, with nothing to scroll.
  await openHow(page);
  const room = await how.locator('.menu-how-page').evaluate((node) => ({
    scroll: node.scrollHeight,
    shown: node.clientHeight,
  }));
  expect(room.scroll).toBeLessThanOrEqual(room.shown);
  const frame = await how.locator('.menu-f').boundingBox();
  expect(frame!.height).toBeLessThanOrEqual(720);
  // The aim, what offline means, heat, near misses, refitting, the signs of the rooms, and every action.
  for (const words of [
    'doors open when you win',
    'far end of the sector',
    'three sectors',
    'every part offline the next hit destroys the mech',
    'Legs walk at 60% speed',
    'A core holds 50% of its heat',
    'Each shot adds heat',
    'opens the refit bay',
    'A near miss',
    'Repair: mends a part',
    'Salvage bay: parts on offer',
  ]) {
    await expect(how).toContainText(words);
  }
  // Each sign is drawn beside its words.
  await expect(how.locator('.menu-how-signs svg polygon').first()).toBeVisible();
  await expect(how.locator('.menu-how-signs svg')).toHaveCount(9);
  const table = how.getByRole('table');
  for (const action of ['Walk', 'Aim', 'Fire', 'Dash', 'Back part', 'Use or pick up', 'Codex']) {
    await expect(table.getByRole('rowheader', { name: action })).toBeVisible();
  }
  await expect(table.getByRole('row', { name: /^Aim Mouse/ })).toBeVisible();
  await expect(table.getByRole('row', { name: /^Fire Left mouse button/ })).toBeVisible();
  await back.click();
  await untilMenu(page, 'title');

  // From the pause menu too.
  await beginRun(page);
  await page.keyboard.press('Escape');
  await choose(page, 'How to play');
  await untilMenu(page, 'how');
  await expect(how).toBeVisible();
  await page.keyboard.press('Escape');
  await untilMenu(page, 'pause');
  await expect(page.getByRole('button', { name: 'How to play' })).toBeFocused();
  expect(errors).toEqual([]);
});

test('how to play: names the keys you chose, and not the ones you gave up', async ({ page }) => {
  await openTitle(page);
  await choose(page, 'Settings');
  await setting(page, 'Dash').click();
  await page.keyboard.press('KeyF');
  await setting(page, 'Use or pick up').click();
  await page.keyboard.press('KeyG');
  await page.keyboard.press('Escape');
  await openHow(page);
  const table = page.getByRole('dialog', { name: 'HOW TO PLAY' }).getByRole('table');
  await expect(table.getByRole('row', { name: /^Dash F, or right mouse button/ })).toBeVisible();
  await expect(table.getByRole('row', { name: /^Use or pick up G / })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'HOW TO PLAY' })).toContainText(
    'G opens the refit bay',
  );
});

test('how to play: a page too tall for its window scrolls by keys', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  await openTitle(page);
  await openHow(page);
  const text = page.locator('.menu-how-page');
  const room = await text.evaluate((node) => node.scrollHeight - node.clientHeight);
  expect(room).toBeGreaterThan(0);
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => text.evaluate((node) => node.scrollTop)).toBeGreaterThan(0);
  const down = await text.evaluate((node) => node.scrollTop);
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => text.evaluate((node) => node.scrollTop)).toBeLessThan(down);
  // The way back is still one press of Esc.
  await page.keyboard.press('Escape');
  await untilMenu(page, 'title');
});

test('the codex tells the elite traits, with their signs, on an enemy you have met', async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'ironveil.save',
      JSON.stringify({ enemies: { husk: 2 }, parts: { 'fission-core': 1, 'lean-core': 1 } }),
    ),
  );
  await openTitle(page);
  await choose(page, 'Codex');
  const codex = page.getByRole('dialog', { name: 'Codex' });
  await codex.getByRole('tab', { name: /^Enemies/ }).click();
  await codex.getByRole('option', { name: 'Husk' }).click();
  const traits = codex.locator('.codex-traits');
  await expect(traits).toContainText('As an elite');
  await expect(traits).toContainText('Plated');
  await expect(traits).toContainText('thick double ring');
  await expect(traits).toContainText('Overcharged');
  await expect(traits).toContainText('crackling ring');
  await expect(traits).toContainText('Swift');
  await expect(traits).toContainText('Streaks behind it');
  await expect(traits).toContainText('Volatile');
  await expect(traits).toContainText('broken ring that beats faster as its health falls');
  // A part's page says what its tier means instead.
  await codex.getByRole('tab', { name: /^Parts/ }).click();
  await codex.getByRole('option', { name: 'Fission core' }).click();
  await expect(codex.locator('.codex-tierline')).toContainText('Plain parts');
  await expect(traits.getByRole('heading')).toHaveText(['Upgrades']);
  // One that can have no upgrade has nothing to tell there at all.
  await codex.getByRole('option', { name: 'Lean core' }).click();
  await expect(traits).toBeHidden();
});

/** A record in which the standard build has won at this level, for a page to open on. */
const wonAt = (level: number) => (page: Page) =>
  page.addInitScript(
    (record) => {
      // Only the first time: a later page must find what the game kept.
      if (localStorage.getItem('ironveil.save') === null)
        localStorage.setItem('ironveil.save', record);
    },
    JSON.stringify({ runs: 1, wins: 1, best: 9000, won: { start: level } }),
  );

test('new run: with nothing won it says how to open level 1 and offers no row', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await openTitle(page);
  await expect(page.locator('.menu-won')).toHaveText('');
  await choose(page, 'New run');
  const screen = page.getByRole('dialog', { name: 'NEW RUN' });
  await expect(screen).toContainText('Win a run with the Standard build to open threat level 1');
  await expect(screen.getByRole('button', { name: /^Threat level/ })).toHaveCount(0);
  await choose(page, 'Standard');
  await untilMenu(page, null);
  expect((await waitSteps(page, 2)).run!.level).toBe(0);
});

test('new run: a level is chosen by the arrow keys, remembered, and begins the run', async ({
  page,
}) => {
  await wonAt(2)(page);
  await page.setViewportSize({ width: 1280, height: 720 });
  await openTitle(page);
  await expect(page.locator('.menu-won')).toContainText('Highest threat won: Standard 2');
  await choose(page, 'New run');
  const screen = page.getByRole('dialog', { name: 'NEW RUN' });
  const row = screen.getByRole('button', { name: /^Threat level/ });
  await expect(row).toContainText('0');
  await expect(screen).toContainText('No rule added');
  // Left and right on the build, or on the row, change the level, and no further than the open ones.
  const standard = screen.getByRole('button', { name: /^Standard/ });
  await standard.focus();
  // The note is one node that changes, which a screen reader reads out; a new one would not be.
  const note = await screen.locator('.menu-threat-note').elementHandle();
  await page.keyboard.press('ArrowLeft');
  await expect(row).toContainText('0');
  for (const level of [1, 2, 3, 3]) {
    await page.keyboard.press('ArrowRight');
    await expect(row).toContainText(String(level));
  }
  await expect(screen).toContainText(
    'New rule: only every second room you clear mends your armour',
  );
  expect(await note!.evaluate((node) => node.isConnected)).toBe(true);
  // Enter on the row would turn it on again; Down goes to it, and Left steps it back.
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(row).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(row).toContainText('2');
  // The seed box still works, at a level, and the run is at it.
  await page.getByLabel('Seed').fill('4321');
  await page.keyboard.press('Enter');
  await untilMenu(page, null);
  const { run } = await waitSteps(page, 2);
  expect([run!.seed, run!.level]).toEqual([4321, 2]);
  // The level is kept for the build: the next New run starts on it.
  await page.keyboard.press('Escape');
  await untilMenu(page, 'pause');
  await expect(page.getByRole('dialog', { name: 'PAUSED' })).toContainText('Threat level 2');
  await choose(page, 'Leave to the title');
  await untilMenu(page, 'title');
  // A new page, with no seed in its address: the record is what remembers.
  await page.goto('./?scenes=0');
  await untilMenu(page, 'title');
  await expect(page.getByRole('button', { name: /^Continue/ })).toContainText('threat 2');
  await choose(page, 'New run');
  await expect(
    page.getByRole('dialog', { name: 'NEW RUN' }).getByRole('button', { name: /^Threat level/ }),
  ).toContainText('2');
});
