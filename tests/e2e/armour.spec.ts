import { expect, test, type Page } from 'playwright/test';
import room from '../../src/data/room.json' with { type: 'json' };
import { colourAt, near, rgb, start, state, toPage, tuning, viewToPage } from './game';

const poll = <T>(read: () => Promise<T>) => expect.poll(read, { timeout: 15_000, intervals: [50] });

/** In the background the game stops stepping, so what is on screen holds still. */
const freeze = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('blur')));
const unfreeze = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('focus')));

/** The colour at the middle of armour pip i, counted from the left. */
async function pipAt(page: Page, i: number): Promise<number[]> {
  const { margin, dashHeight, heatHeight, barGap, pipSize, pipGap } = tuning.hud;
  const y = tuning.view.height - margin - dashHeight - barGap - heatHeight - barGap - pipSize / 2;
  const x = margin + i * (pipSize + pipGap) + pipSize / 2;
  return colourAt(page, await viewToPage(page, x, y));
}

test('with invulnerability off, stress bullets take pips until the room resets', async ({
  page,
}) => {
  // A thousand bullets land hits within a few seconds.
  const errors = await start(page, '&stress=1000&debug=1');
  const toggle = page.getByRole('checkbox', { name: 'invulnerable' });
  await expect(toggle).toBeChecked();
  expect((await state(page)).player.pips).toBe(3);
  await toggle.uncheck();
  await poll(async () => (await state(page)).invulnerableToggle).toBe(false);
  await expect(page.locator('#debug-panel .status')).not.toContainText('you cannot be hit');

  // A hit: the HUD shows the pips left, lit from the left.
  await poll(async () => (await state(page)).player.pips).toBeLessThan(3);
  await freeze(page);
  const hit = (await state(page)).player;
  for (let i = 0; i < tuning.armour.pips; i++) {
    const want = i < hit.pips ? tuning.hud.pipColor : tuning.hud.trackColor;
    expect(near(await pipAt(page, i), rgb(want)), `pip ${i}`).toBe(true);
  }
  await unfreeze(page);

  // Down: the mech and its white hitbox vanish.
  await poll(async () => (await state(page)).player.down).toBe(true);
  await freeze(page);
  const down = (await state(page)).player;
  expect(down.pips).toBe(0);
  expect(down.invulnerable).toBe(true);
  const cockpit = await colourAt(page, await toPage(page, down.x, down.y));
  expect(near(cockpit, rgb(tuning.hitbox.color))).toBe(false);
  await unfreeze(page);

  // Then the room resets: a fresh mech at the start, and the toggle still off.
  await poll(async () => (await state(page)).player.down).toBe(false);
  const fresh = await state(page);
  expect([fresh.player.x, fresh.player.y]).toEqual([room.playerStart.x, room.playerStart.y]);
  expect(fresh.invulnerableToggle).toBe(false);
  await expect(toggle).not.toBeChecked();
  expect(errors).toEqual([]);
});
