import { expect, test, type Page } from 'playwright/test';
import parts from '../../src/data/parts.json' with { type: 'json' };
import room from '../../src/data/room.json' with { type: 'json' };
import { bayClosed, bayOf, browseTo, dropAtFeet, openBay } from './bay';
import { fit, oneHusk, poll, theEnemy } from './foes';
import { open, openContent, start, state, waitSteps } from './game';
import { exposureOf, hideout, passedBy, record } from './veil';
import { goTo, walkTo } from './run';

/** Exposure and phantom bullets (plan, Phase 5), through the real page. */

const VEIL = [
  ['head', 'second-sight'],
  ['leftArm', 'echo-carbine'],
  ['rightArm', 'hollow-lance'],
  ['legs', 'slip-legs'],
  ['core', 'null-core'],
  ['back', 'stillness'],
] as const;

/** Fills the panel's phantom numbers: every volley doubled once there is exposure to do it. */
async function certainPhantoms(page: Page, turnDeg?: number) {
  await page.getByLabel('phantoms.chancePerPoint', { exact: true }).fill('0.5');
  await page.getByLabel('phantoms.mostChance', { exact: true }).fill('1');
  if (turnDeg !== undefined)
    await page.getByLabel('phantoms.turnDeg', { exact: true }).fill(String(turnDeg));
}

test('no phantoms without exposure; Veil parts add theirs, and phantoms come', async ({ page }) => {
  test.slow();
  const errors = await start(page, '&debug=1');
  await page.getByRole('checkbox', { name: 'invulnerable' }).check();
  // Even if every point were certain, nothing doubles a volley at no exposure.
  await certainPhantoms(page);
  const plain = await state(page);
  expect(plain.mech.exposure).toBe(0);
  expect(Object.values(plain.build).reduce((sum, id) => sum + exposureOf(id), 0)).toBe(0);
  const watch = await record(page);
  await poll(async () => (await state(page)).tick).toBeGreaterThan(plain.tick + 300);
  const calm = await watch.stop();
  expect(calm.filter((frame) => frame.enemy > 0).length, 'enemy fire was seen').toBeGreaterThan(10);
  expect(Math.max(...calm.map((frame) => frame.phantoms))).toBe(0);

  // Each part adds its own number, and the build's exposure is their sum.
  let total = 0;
  for (const [slot, id] of VEIL) {
    await fit(page, { [slot]: id });
    const now = await state(page);
    total = Object.values(now.build).reduce((sum, each) => sum + exposureOf(each), 0);
    expect(now.mech.exposure, `with ${id}`).toBe(total);
    expect(exposureOf(id), `${id} adds some`).toBeGreaterThanOrEqual(1);
    expect(exposureOf(id), `${id} adds few`).toBeLessThanOrEqual(3);
  }
  expect(total).toBe(VEIL.reduce((sum, [, id]) => sum + exposureOf(id), 0));

  // Phantoms come within a bounded time, never more than there are bullets, and are marked.
  await poll(async () => (await state(page)).bullets.phantoms).toBeGreaterThan(0);
  const now = await state(page);
  expect(now.bullets.phantoms).toBeLessThanOrEqual(now.bullets.enemy);
  expect(now.bullets.firstEnemy.filter((bullet) => bullet.phantom).length).toBeLessThanOrEqual(
    now.bullets.phantoms,
  );
  expect(errors).toEqual([]);
});

test('a phantom passes through you and costs nothing, where cover stops the real bullets', async ({
  page,
}) => {
  test.slow();
  const errors = await start(page, '&debug=1');
  // A volley's double is turned a degree, so that it flies through the mech where the real one would.
  await certainPhantoms(page, 1);
  await fit(page, { back: 'stillness' });
  await oneHusk(page);
  const { enemy, now } = await theEnemy(page);
  const body = now.mech.player.bodyRadius;
  const route = hideout(enemy, now.player, now.cover, room, body, 800);
  expect(route, 'the room has cover to stand behind').not.toBeNull();
  for (const to of route!) await walkTo(page, to, 6);
  await waitSteps(page, 30);

  // Now it can be hurt. The block is between the Husk and the mech, so no real bullet reaches it.
  await page.getByRole('checkbox', { name: 'invulnerable' }).uncheck();
  await page.getByRole('button', { name: 'Repair all' }).click();
  const watch = await record(page);
  const through = (frames: Awaited<ReturnType<typeof watch.read>>) =>
    frames.filter((frame) =>
      frame.theirs.some((b) => b.phantom && passedBy(b, frame) <= body + b.radius),
    );
  await poll(async () => through(await watch.read()).length).toBeGreaterThanOrEqual(6);
  const frames = await watch.stop();

  expect(
    frames.some((frame) => frame.theirs.some((b) => !b.phantom)),
    'real bullets flew too',
  ).toBe(true);
  // Soundness: no real bullet ever came near, so a pip lost could only have been a phantom's.
  for (const frame of frames) {
    for (const b of frame.theirs) {
      if (!b.phantom) expect(passedBy(b, frame)).toBeGreaterThan(body + b.radius);
    }
  }
  expect(through(frames).length).toBeGreaterThanOrEqual(6);
  expect(frames.every((frame) => frame.vulnerable)).toBe(true);
  expect(frames.every((frame) => frame.pips === now.mech.armour.pips)).toBe(true);
  expect(frames.every((frame) => frame.lastLost === null)).toBe(true);
  expect(errors).toEqual([]);
});

test('the bay shows exposure only when the build has some', async ({ page }) => {
  const errors = await start(page, '&debug=1');
  const bay = bayOf(page);
  const totals = page.getByRole('region', { name: 'Mech totals' }).locator('.bay-t:not([hidden])');

  /** Opens the bay on a drop, then looks at a fitted part so that nothing is previewed. */
  const look = async (): Promise<void> => {
    await page.getByLabel('enemies.count').fill('0');
    await dropAtFeet(page);
    await openBay(page);
    const dropped = (await state(page)).refit?.selected;
    await bay.slot(dropped === 'core' ? 1 : 0).click();
    await poll(async () => (await state(page)).refit?.salvageId).toBeNull();
  };
  await look();
  expect((await state(page)).mech.exposure).toBe(0);
  await expect(totals).toHaveCount(6);
  await expect(totals.filter({ hasText: 'Exposure' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await bayClosed(page);

  await fit(page, { head: 'second-sight', back: 'stillness' });
  const want = exposureOf('second-sight') + exposureOf('stillness');
  expect((await state(page)).mech.exposure).toBe(want);
  await look();
  await expect(totals).toHaveCount(7);
  await expect(totals.filter({ hasText: 'Exposure' })).toHaveText(
    new RegExp(`^Exposure\\s*${want}`),
  );
  expect(errors).toEqual([]);
});

/** The bay's slot for each kind of part, as its buttons are ordered. */
const SLOT_BUTTON = { core: 0, legs: 1, arm: 2, head: 4, back: 5 } as const;

test('the codex knows a Veil part only once it has been fitted', async ({ page }) => {
  test.slow();
  // Veil parts come only from a run's loot. The third sector's stands offer
  // them at times, by the run's seed, so look for a seed whose stands do.
  const errors: string[] = [];
  let drop: { id: number; partId: string; x: number; y: number } | null = null;
  for (let seed = 1; seed <= 60 && !drop; seed++) {
    errors.push(...(await open(page, `seed=${seed}&debug=1`)));
    await goTo(page, 2, 'bay');
    const offer = (await state(page)).salvage.find((item) => exposureOf(item.partId) > 0);
    if (offer) drop = { id: offer.id, partId: offer.partId, x: offer.x, y: offer.y };
  }
  expect(drop, 'a Veil part on a stand').not.toBeNull();
  const { id, partId } = drop!;
  // Room for any part.
  await openContent(page, 'parts.json');
  await page.getByLabel('fission-core.powerSupply').fill('99');
  await page.locator('#debug-panel .status').click();
  await page.locator('#debug-panel details').evaluateAll((all: HTMLDetailsElement[]) => {
    for (const each of all) each.open = false;
  });
  const data = parts.find((part) => part.id === partId)!;

  const codex = page.getByRole('dialog', { name: 'Codex' });
  const showCodex = async (): Promise<void> => {
    await page.keyboard.press('KeyC');
    await expect(codex).toBeVisible();
    await expect.poll(async () => (await state(page)).picture.showing).toBe('codex');
  };
  await showCodex();
  await codex
    .getByRole('option')
    .nth(parts.findIndex((part) => part.id === partId))
    .click();
  expect((await state(page)).codex).toMatchObject({ kind: 'parts', page: partId, known: false });
  await expect(codex.getByRole('article')).toContainText('Not fitted yet');
  await page.keyboard.press('KeyC');
  await expect(codex).toBeHidden();

  // Fit it as a player would: walk to it and press E.
  await walkTo(page, drop!, 10);
  await openBay(page);
  await bayOf(page)
    .slot(SLOT_BUTTON[data.slot as keyof typeof SLOT_BUTTON])
    .click();
  await browseTo(page, id);
  await bayOf(page).equip.click();
  await poll(async () => Object.values((await state(page)).build)).toContain(partId);
  await page.keyboard.press('Escape');
  await bayClosed(page);

  await showCodex();
  const now = (await state(page)).codex;
  expect(now).toMatchObject({ kind: 'parts', page: partId, known: true });
  await expect(codex.getByRole('heading', { level: 2 })).toHaveText(data.name);
  await expect(codex.getByRole('article')).toContainText('Fitted once');
  await expect(codex.getByRole('article')).toContainText(data.description);
  const terms = codex.getByRole('term');
  const at = (await terms.allTextContents()).indexOf('Exposure');
  expect(at, 'an Exposure row').toBeGreaterThanOrEqual(0);
  await expect(codex.getByRole('definition').nth(at)).toHaveText(String(exposureOf(partId)));
  expect(errors).toEqual([]);
});
