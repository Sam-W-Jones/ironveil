import { expect, test, type Page } from 'playwright/test';
import type { TestState } from '../../src/game/testHook';
import type { Save } from '../../src/save/record';
import { bayClosed, bayUp } from './bay';
import { open, openContent, state, waitSteps } from './game';
import { beginRun, choose, openTitle, untilMenu } from './menus';
import { goTo, runState, untilRun } from './run';

/** What the browser keeps from one page to the next: the run in progress, and the record (plan, Phase 5). */

/** The record as the browser holds it now, or null when there is none. */
const saved = (page: Page): Promise<Save | null> =>
  page.evaluate(() => JSON.parse(localStorage.getItem('ironveil.save') ?? 'null') as Save | null);

const seedInAddress = (page: Page): string | null => new URL(page.url()).searchParams.get('seed');

/** Opens a run on seed 7 that the page takes for one it drew itself, so that it is saved, and always the same. */
async function openDrawn(page: Page): Promise<string[]> {
  await page.addInitScript(() => {
    if (location.search.includes('seed=7')) history.replaceState({ drawnSeed: 7 }, '');
  });
  // An address that names a build starts at once, without the title.
  return open(page, 'seed=7&debug=1&build=start');
}

/** What of a run must come back. */
const kept = ({ run, build, player, salvage }: TestState) => ({
  seed: run!.seed,
  sector: run!.sector,
  roomId: run!.roomId,
  phase: run!.phase,
  doors: run!.doors,
  benchUsed: run!.benchUsed,
  fitted: run!.stats.partsFitted,
  cleared: run!.stats.roomsCleared,
  build,
  pips: player.pips,
  offline: player.offline,
  salvage,
});

test('?continue=1 brings back the room, the build and the pips', async ({ page }) => {
  test.slow();
  const errors = await openDrawn(page);
  // Stand in a fight until something hits you, then leave it for the salvage bay.
  await goTo(page, 0, 'fight');
  await expect
    .poll(async () => (await state(page)).player.pips)
    .toBeLessThan((await state(page)).mech.armour.pips);
  await page.getByRole('checkbox', { name: 'invulnerable' }).check();
  await goTo(page, 0, 'bay');
  // Take one of the parts it offers.
  await page.locator('#game').click();
  await page.keyboard.press('KeyE');
  await bayUp(page);
  await page.keyboard.press('Enter');
  await untilRun(page, 'a part is fitted', (run) => run.stats.partsFitted === 1);
  await page.keyboard.press('Escape');
  await bayClosed(page);
  const before = kept(await waitSteps(page, 5));
  expect(before.pips).toBeLessThan((await state(page)).mech.armour.pips);
  expect(before.seed).toBe(7);

  await open(page, 'continue=1');
  const after = await state(page);
  expect(kept(after)).toEqual(before);
  // Played time goes on from where it was.
  expect(after.run!.stats.steps).toBeGreaterThan(60);
  expect(seedInAddress(page)).toBe('7');
  // The next page can take it up as well.
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!window.ironveil?.state())).toBe(true);
  expect(kept(await state(page))).toEqual(before);
  expect(errors).toEqual([]);
});

test('a run that was lost is not offered again', async ({ page }) => {
  test.slow();
  const errors = await openDrawn(page);
  expect((await saved(page))!.run).not.toBeNull();
  await openContent(page, 'parts.json');
  await page.getByLabel('fission-core.pips').fill('1');
  await goTo(page, 1, 'fight');
  await untilRun(page, 'the mech is lost', (run) => run.ended === 'lost', 60_000);
  await expect.poll(async () => (await saved(page))!.runs).toBe(1);
  const record = (await saved(page))!;
  expect(record.run).toBeNull();
  expect(record.past).toMatchObject([{ seed: 7, won: false, sector: 2 }]);

  await open(page, 'continue=1');
  const run = await runState(page);
  expect(run).toMatchObject({ sector: 0, kind: 'start', ended: null });
  expect(run.seed).not.toBe(7);
  expect(errors).toEqual([]);
});

test('a typed seed and the sandbox leave the saved run alone', async ({ page }) => {
  const errors = await openTitle(page);
  await beginRun(page);
  const { seed } = await runState(page);
  const parts = (await saved(page))!.parts;
  await open(page, `seed=${seed === 7 ? 8 : 7}`);
  await open(page, 'mode=sandbox');
  const record = (await saved(page))!;
  expect(record.run!.state.run.seed).toBe(seed);
  // The run on the typed seed fitted its parts once more. The sandbox counts nothing.
  for (const [id, times] of Object.entries(parts)) expect(record.parts[id]).toBe(times * 2);
  await open(page, 'continue=1');
  expect((await runState(page)).seed).toBe(seed);
  expect(errors).toEqual([]);
});

test('a seed the page drew is no typed one after a reload', async ({ page }) => {
  await openTitle(page);
  await beginRun(page);
  const { seed } = await runState(page);
  expect(seedInAddress(page)).toBe(String(seed));
  await page.reload();
  // A typed one would start at once. This opens on the title, with the run there to continue.
  await untilMenu(page, 'title');
  await choose(page, 'Continue');
  await untilMenu(page, null);
  expect((await runState(page)).seed).toBe(seed);
});

test('plays on where the browser refuses to keep anything', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get: () => {
        throw new DOMException('denied', 'SecurityError');
      },
    });
  });
  const errors = await open(page, 'continue=1');
  await waitSteps(page, 10);
  await page.keyboard.press('KeyC');
  await expect(page.getByRole('dialog', { name: 'Codex' })).toBeVisible();
  expect(errors).toEqual([]);
});
