import { expect, test } from 'playwright/test';
import { SLOT_NAMES as SLOTS } from '../../src/sim/build';
import { freeze, near, rgb, slotMarkAt, start, state, tuning, unfreeze } from './game';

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
  const { player, build, picture } = await state(page);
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
  // The stage draws those parts as offline too, and no others that are fitted.
  const dark = picture.fight.mech.dark.filter((slot) => build[slot] !== null);
  expect(dark).toEqual(player.offline);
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
