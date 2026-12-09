import { expect, test, type Page } from 'playwright/test';
import { colourAt, freeze, near, rgb, start, state, tuning, unfreeze, viewToPage } from './game';

const SLOTS = ['core', 'legs', 'leftArm', 'rightArm', 'head', 'back'] as const;

/** The colour in the middle of slot mark i, in the row above the pips. */
async function slotMarkAt(page: Page, i: number): Promise<number[]> {
  const look = tuning.hud;
  const pipTop =
    tuning.view.height -
    look.margin -
    look.dashHeight -
    look.barGap -
    look.heatHeight -
    look.barGap -
    look.pipSize;
  const y = pipTop - look.barGap - look.slotSize / 2;
  const x = look.margin + i * (look.slotSize + look.slotGap) + look.slotSize / 2;
  return colourAt(page, await viewToPage(page, x, y));
}

test('once the pips are gone, hits take parts offline, and the panel repairs them', async ({
  page,
}) => {
  // A thousand bullets land hits within a few seconds.
  const errors = await start(page, '&stress=1000&debug=1');
  // No flash on a lost part's mark, so each mark shows its steady colour.
  await page.getByLabel('hud.lostFlashMs').fill('0');
  const toggle = page.getByRole('checkbox', { name: 'invulnerable' });
  await toggle.uncheck();
  await expect
    .poll(async () => (await state(page)).player.offline.length, { timeout: 15_000 })
    .toBeGreaterThan(0);
  await toggle.check();
  await freeze(page);
  const { player, build } = await state(page);
  expect(player.pips).toBe(0);
  expect(player.down).toBe(false);
  // The starting build: the core, legs and left arm, and the core goes last.
  expect(player.offline).not.toContain('core');
  for (const [i, slot] of SLOTS.entries()) {
    const mark = await slotMarkAt(page, i);
    if (build[slot] === null) {
      expect(near(mark, rgb(tuning.hud.slotColor)), `${slot} is empty`).toBe(false);
      continue;
    }
    const offline = player.offline.includes(slot);
    const want = offline ? tuning.hud.slotOfflineColor : tuning.hud.slotColor;
    expect(near(mark, rgb(want)), `${slot} ${offline ? 'offline' : 'working'}`).toBe(true);
  }
  await unfreeze(page);
  await expect(page.locator('#debug-panel .status')).toContainText(
    `offline ${player.offline.join(', ')}`,
  );

  await page.getByRole('button', { name: 'Repair all' }).click();
  const repaired = (await state(page)).player;
  expect(repaired.offline).toEqual([]);
  expect(repaired.pips).toBe(3);
  await expect(page.locator('#debug-panel .status')).not.toContainText('offline');
  expect(errors).toEqual([]);
});
