import { expect, test, type Page } from 'playwright/test';
import enemies from '../../src/data/enemies.json' with { type: 'json' };
import parts from '../../src/data/parts.json' with { type: 'json' };
import { bayUp } from './bay';
import { open, state, waitSteps } from './game';
import { PAD, plugIn, tap } from './menus';
import { goTo, untilRun } from './run';

/** The codex in the browser: its pages, its keys and the mouse, and that the game waits under it (plan, Phase 5). */

const nameOf = (id: string): string =>
  [...parts, ...enemies].find((thing) => thing.id === id)?.name ?? id;

/** The codex's words and buttons, found as a reader of the page would. */
function codexOf(page: Page) {
  const root = page.getByRole('dialog', { name: 'Codex' });
  return {
    root,
    list: root.getByRole('listbox'),
    options: root.getByRole('option'),
    picked: root.getByRole('option', { selected: true }),
    tab: (name: string) => root.getByRole('tab', { name }),
    page: root.getByRole('article'),
    name: root.getByRole('heading', { level: 2 }),
    close: root.getByRole('button', { name: 'Close the codex' }),
  };
}

const pageNow = async (page: Page) => (await state(page)).codex;

/** Opens the codex as a player would, and waits until it has its picture. */
async function openCodex(page: Page) {
  await page.keyboard.press('KeyC');
  const codex = codexOf(page);
  await expect(codex.root).toBeVisible();
  await expect.poll(async () => (await state(page)).picture.showing).toBe('codex');
  return codex;
}

/** Lets the page draw this many frames. */
const frames = (page: Page, count: number): Promise<void> =>
  page.evaluate(
    (count) =>
      new Promise<void>((resolve) => {
        const next = (left: number): void => {
          if (left === 0) resolve();
          else requestAnimationFrame(() => next(left - 1));
        };
        next(count);
      }),
    count,
  );

/** Starts with these in the record, as if from earlier runs. */
const remember = (page: Page, record: object): Promise<unknown> =>
  page.addInitScript((text) => localStorage.setItem('ironveil.save', text), JSON.stringify(record));

test('opens on a part you have fitted, with the world still under it until it closes', async ({
  page,
}) => {
  const errors = await open(page, 'seed=7');
  const codex = await openCodex(page);
  const before = await state(page);
  const core = before.build.core!;
  expect(before.codex).toMatchObject({ kind: 'parts', page: core, known: true });

  await expect(codex.name).toHaveText(nameOf(core));
  await expect(codex.page).toContainText(`01 / ${parts.length}`);
  await expect(codex.page).toContainText(parts.find(({ id }) => id === core)!.description);
  await expect(codex.page).toContainText('Fitted once');
  await expect(codex.page.getByRole('term').first()).toHaveText('Armour pips');
  await expect(codex.page.getByRole('definition').first()).toHaveText('3');
  await expect(codex.picked).toHaveText(nameOf(core));

  // The model turns by itself, and nothing else does: not even with a key and the trigger held.
  await page.keyboard.down('KeyD');
  await page.keyboard.down('Space');
  await expect.poll(async () => (await pageNow(page))!.yaw).toBeGreaterThan(before.codex!.yaw);
  await frames(page, 10);
  const after = await state(page);
  expect(after.tick).toBe(before.tick);
  expect(after.player).toEqual(before.player);
  await page.keyboard.up('KeyD');
  await page.keyboard.up('Space');

  await page.keyboard.press('Escape');
  await expect(codex.root).toBeHidden();
  const back = await waitSteps(page, 10);
  expect(back.codex).toBeNull();
  expect(back.picture.showing).toBe('fight');
  // What was pressed under the codex did not reach the mech.
  expect(back.player).toMatchObject({ x: before.player.x, y: before.player.y, dashing: false });
  expect(errors).toEqual([]);
});

test('shows what you have not met as a dark shape, and names it nowhere', async ({ page }) => {
  const errors = await open(page, 'seed=7');
  const codex = await openCodex(page);
  const { build } = await state(page);
  /** The brightest pixel in the middle of the page, where the model is. */
  const brightest = async (): Promise<number> => {
    await frames(page, 30);
    const { width, height } = page.viewportSize()!;
    const clip = { x: width * 0.38, y: height * 0.3, width: width * 0.22, height: height * 0.3 };
    const png = (await page.screenshot({ clip })).toString('base64');
    return page.evaluate(async (png) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const canvas = new OffscreenCanvas(image.width, image.height);
      const context = canvas.getContext('2d')!;
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(0, 0, image.width, image.height);
      return data.reduce((most, value, i) => (i % 4 === 3 ? most : Math.max(most, value)), 0);
    }, png);
  };
  const known = await brightest();
  await page.keyboard.press('ArrowDown');
  const now = (await pageNow(page))!;
  expect(now).toMatchObject({ kind: 'parts', known: false });
  expect(Object.values(build)).not.toContain(now.page);
  await expect(codex.name).toHaveText('—');
  await expect(codex.name).toHaveAccessibleName('Not met yet');
  await expect(codex.page).toContainText(`02 / ${parts.length}`);
  await expect(codex.page).toContainText('Not fitted yet');
  await expect(codex.page.getByRole('term')).toHaveCount(0);
  expect(await brightest()).toBeLessThan(known / 2);

  // Nothing on the page, seen or not, gives a name or an id away.
  const fitted = new Set(Object.values(build));
  for (const things of [parts, enemies]) {
    const html = await codex.root.innerHTML();
    for (const { id, name, description } of things) {
      if (fitted.has(id)) continue;
      expect(html, id).not.toContain(`>${name}<`);
      expect(html, id).not.toContain(`"${id}"`);
      expect(html, id).not.toContain(description);
    }
    await page.keyboard.press('ArrowRight');
  }
  await expect(codex.options).toHaveCount(enemies.length);
  await expect(codex.tab('Enemies')).toContainText(`0 / ${enemies.length}`);
  expect(errors).toEqual([]);
});

test('works by keys alone, and remembers the page', async ({ page }) => {
  await remember(page, { enemies: { husk: 2 } });
  const errors = await open(page, 'seed=7');
  const codex = await openCodex(page);
  await expect(codex.list).toBeFocused();

  // Between the lists, and through one of them.
  await page.keyboard.press('ArrowRight');
  await expect(codex.tab('Enemies')).toHaveAttribute('aria-selected', 'true');
  expect(await pageNow(page)).toMatchObject({ kind: 'enemies', page: 'husk', known: true });
  await expect(codex.name).toHaveText('Husk');
  await expect(codex.page).toContainText('Destroyed twice');
  await page.keyboard.press('End');
  await expect(codex.page).toContainText(`${enemies.length} / ${enemies.length}`);
  await expect(codex.picked).toBeInViewport();
  await page.keyboard.press('ArrowDown');
  await expect(codex.page).toContainText(`${enemies.length} / ${enemies.length}`);
  await page.keyboard.press('KeyW');
  await expect(codex.page).toContainText(`${enemies.length - 1} / ${enemies.length}`);
  await page.keyboard.press('Home');
  await expect(codex.name).toHaveText('Husk');

  // Enter goes to the page, and Tab goes round everything, always somewhere you can see.
  await page.keyboard.press('Enter');
  await expect(codex.page).toBeFocused();
  for (const stop of [codex.close, codex.tab('Enemies'), codex.list, codex.page]) {
    await page.keyboard.press('Tab');
    await expect(stop).toBeFocused();
    const mark = stop === codex.list ? codex.picked : stop;
    const drawn = await mark.evaluate((node) => {
      const { outlineStyle, boxShadow } = getComputedStyle(node);
      return outlineStyle !== 'none' || boxShadow !== 'none';
    });
    expect(drawn).toBe(true);
  }
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(codex.tab('Enemies')).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(codex.tab('Parts')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  await expect(codex.root).toBeHidden();

  // C closes it too, and it opens where you left it.
  await openCodex(page);
  await expect(codex.name).toHaveText('Husk');
  await page.keyboard.press('KeyC');
  await expect(codex.root).toBeHidden();
  await waitSteps(page, 5);
  expect(errors).toEqual([]);
});

test('reads a page longer than the screen by keys alone', async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 540 });
  await remember(page, {
    parts: { 'charge-lance': 5, 'arc-blade': 2 },
    couplings: { longedge: 1 },
  });
  const errors = await open(page, 'seed=7');
  const codex = await openCodex(page);
  await codex.options.filter({ hasText: 'Charge lance' }).click();
  await expect(codex.name).toHaveText('Charge lance');
  const scrolled = () => codex.page.evaluate((node) => node.scrollTop);
  const left = () =>
    codex.page.evaluate((node) => node.scrollHeight - node.clientHeight - node.scrollTop);
  expect(await left()).toBeGreaterThan(20);
  await expect(codex.root.getByText('Enter to read on')).toBeVisible();

  // Enter goes to the page, and what walks the list then moves it instead.
  await page.keyboard.press('Enter');
  await expect(codex.page).toBeFocused();
  const more = codex.root.getByText('Arrows to read on');
  await expect(more).toBeVisible();
  await page.keyboard.press('ArrowDown');
  expect(await scrolled()).toBeGreaterThan(20);
  await page.keyboard.press('End');
  expect(await left()).toBeLessThan(2);
  await expect(more).toBeHidden();
  await expect(codex.name).toHaveText('Charge lance');
  await page.keyboard.press('Home');
  expect(await scrolled()).toBe(0);

  // Enter again goes back to the list, which walks as before, and the next page starts at its top.
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect(codex.list).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(codex.name).not.toHaveText('Charge lance');
  expect(await scrolled()).toBe(0);
  expect(errors).toEqual([]);
});

test('reads a long page with a controller too, and names its buttons', async ({ page }) => {
  await plugIn(page);
  await page.setViewportSize({ width: 960, height: 540 });
  await remember(page, { parts: { 'charge-lance': 5 }, couplings: { longedge: 1 } });
  const errors = await open(page, 'seed=7');
  await tap(page, PAD.select);
  const codex = codexOf(page);
  await codex.options.filter({ hasText: 'Charge lance' }).click();
  await expect(codex.name).toHaveText('Charge lance');
  await expect(codex.root.getByText('A to read on')).toBeVisible();
  await tap(page, PAD.a);
  await expect(codex.root.getByText('Left stick or cross to read on')).toBeVisible();
  await tap(page, PAD.down);
  expect(await codex.page.evaluate((node) => node.scrollTop)).toBeGreaterThan(20);
  await expect(codex.name).toHaveText('Charge lance');
  expect(errors).toEqual([]);
});

test('works by the mouse alone, and a drag turns the model', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await remember(page, { parts: { 'charge-lance': 5 }, enemies: { gatekeeper: 1 } });
  const errors = await open(page, 'seed=7');
  const codex = await openCodex(page);
  await codex.options.filter({ hasText: 'Charge lance' }).click();
  await expect(codex.name).toHaveText('Charge lance');
  await expect(codex.page).toContainText('Fitted 5 times');

  // With less motion asked for, it stands still until you turn it.
  await frames(page, 20);
  const { yaw } = (await pageNow(page))!;
  await frames(page, 20);
  expect((await pageNow(page))!.yaw).toBe(yaw);
  const { width, height } = page.viewportSize()!;
  await page.mouse.move(width * 0.5, height * 0.5);
  await page.mouse.down();
  await page.mouse.move(width * 0.6, height * 0.5, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await pageNow(page))!.yaw).toBeGreaterThan(yaw + 0.2);

  await codex.tab('Enemies').click();
  await codex.options.filter({ hasText: 'Gatekeeper' }).click();
  await expect(codex.page).toContainText('Destroyed once');
  await expect(codex.page).toContainText('Boss');
  await codex.close.click();
  await expect(codex.root).toBeHidden();
  await waitSteps(page, 5);
  expect(errors).toEqual([]);
});

test('stays shut in a fight and in the refit bay', async ({ page }) => {
  const errors = await open(page, 'seed=7&debug=1');
  await page.getByRole('checkbox', { name: 'invulnerable' }).check();
  await goTo(page, 0, 'fight');
  await untilRun(page, 'the fight begins', (run) => run.phase === 'fighting');
  await page.locator('#game').click();
  await page.keyboard.press('KeyC');
  await waitSteps(page, 10);
  expect((await state(page)).codex).toBeNull();
  await goTo(page, 0, 'bay');
  await page.keyboard.press('KeyE');
  await bayUp(page);
  await page.keyboard.press('KeyC');
  await waitSteps(page, 10);
  expect((await state(page)).codex).toBeNull();
  await expect(codexOf(page).root).toBeHidden();
  expect(errors).toEqual([]);
});
