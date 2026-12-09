import { expect, test, type Page } from 'playwright/test';
import room from '../../src/data/room.json' with { type: 'json' };
import {
  colourAt,
  freeze,
  near,
  nearer,
  rgb,
  start,
  state,
  toPage,
  tuning,
  unfreeze,
  viewToPage,
} from './game';

const poll = <T>(read: () => Promise<T>) => expect.poll(read, { timeout: 15_000, intervals: [50] });

/** The colour at the middle of armour pip i, counted from the left. */
async function pipAt(page: Page, i: number): Promise<number[]> {
  const { margin, dashHeight, heatHeight, barGap, pipSize, pipGap } = tuning.hud;
  const y = tuning.view.height - margin - dashHeight - barGap - heatHeight - barGap - pipSize / 2;
  const x = margin + i * (pipSize + pipGap) + pipSize / 2;
  return colourAt(page, await viewToPage(page, x, y));
}

test('with invulnerability off, stress bullets take pips and parts until the room resets', async ({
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
  for (let i = 0; i < (await state(page)).mech.armour.pips; i++) {
    const want = i < hit.pips ? tuning.hud.pipColor : tuning.hud.trackColor;
    expect(near(await pipAt(page, i), rgb(want)), `pip ${i}`).toBe(true);
  }
  await unfreeze(page);

  // Down, once the parts are gone too: the mech and its white hitbox vanish.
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

test('a hit covers the mech in its hit colour, fading out', async ({ page }) => {
  // Few enough bullets that most of the mech is clear of them, and enough
  // that one soon hits.
  const errors = await start(page, '&stress=200&debug=1');
  // A long flash, so the check lands well inside it on a slow machine.
  await page.getByLabel('mech.hitFlashMs').fill('1000');
  await page.getByRole('checkbox', { name: 'invulnerable' }).uncheck();
  await expect
    .poll(async () => (await state(page)).player.pips, { timeout: 15_000, intervals: [20] })
    .toBeLessThan(3);
  await freeze(page);
  const { player } = await state(page);
  const hit = rgb(tuning.mech.hitColor);
  const body = rgb(tuning.mech.bodyColor);
  // Round the cockpit, clear of the hitbox, and inside the mech whichever way it faces.
  const spots = [
    [-8, -8],
    [8, -8],
    [-8, 8],
    [8, 8],
    [0, 9],
  ] as const;
  let flashed = 0;
  for (const [dx, dy] of spots) {
    const seen = await colourAt(page, await toPage(page, player.x + dx, player.y + dy));
    if (nearer(seen, hit, body)) flashed += 1;
  }
  // A passing bullet may cover one or two of them.
  expect(flashed).toBeGreaterThanOrEqual(3);
  // The click on the toggle started the sound, so the hit was heard.
  expect((await state(page)).sound.played.hurt).toBeGreaterThan(0);
  await unfreeze(page);
  expect(errors).toEqual([]);
});
