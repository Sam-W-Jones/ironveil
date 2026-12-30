import { expect, test } from 'playwright/test';
import room from '../../src/data/room.json' with { type: 'json' };
import {
  colourAt,
  fightOf,
  freeze,
  near,
  pipColour,
  rgb,
  start,
  state,
  thickBars,
  toPage,
  tuning,
  unfreeze,
} from './game';

const poll = <T>(read: () => Promise<T>) => expect.poll(read, { intervals: [50] });

test('with invulnerability off, stress bullets take pips and parts until the room resets', async ({
  page,
}) => {
  // A thousand bullets land hits within a few seconds.
  const errors = await start(page, '&stress=1000&debug=1');
  await thickBars(page);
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
    expect(near(await pipColour(page, i), rgb(want)), `pip ${i}`).toBe(true);
  }
  await unfreeze(page);

  // Down, once the parts are gone too: the white hitbox vanishes at once, and
  // the mech burns away on the stage and is gone before the room resets.
  await poll(async () => (await state(page)).player.down).toBe(true);
  await freeze(page);
  const down = (await state(page)).player;
  expect(down.pips).toBe(0);
  expect(down.invulnerable).toBe(true);
  const cockpit = await colourAt(page, await toPage(page, down.x, down.y));
  expect(near(cockpit, rgb(tuning.hitbox.color))).toBe(false);
  await unfreeze(page);
  await page.waitForFunction(() => {
    const now = window.ironveil?.state();
    return now !== null && now !== undefined && now.player.down && !now.picture.fight.mech.visible;
  });

  // Then the room resets: a fresh mech at the start, and the toggle still off.
  await poll(async () => (await state(page)).player.down).toBe(false);
  const fresh = await state(page);
  expect([fresh.player.x, fresh.player.y]).toEqual([room.playerStart.x, room.playerStart.y]);
  expect(fresh.invulnerableToggle).toBe(false);
  await poll(async () => (await fightOf(page)).mech.visible).toBe(true);
  await expect(toggle).not.toBeChecked();
  expect(errors).toEqual([]);
});

test('a hit covers the mech in its hit colour, fading out', async ({ page }) => {
  // Few enough bullets that a hit does not come at once, and enough that one soon does.
  const errors = await start(page, '&stress=200&debug=1');
  // The longest flash, so the check lands well inside it on a slow machine.
  await page.getByLabel('mech.hitFlashMs').fill('3000');
  await expect(page.getByLabel('mech.hitFlashMs')).toHaveValue('3000');
  const toggle = page.getByRole('checkbox', { name: 'invulnerable' });
  await toggle.uncheck();
  await expect
    .poll(async () => (await state(page)).player.pips, { intervals: [20] })
    .toBeLessThan(3);
  // Held still while it is read.
  await freeze(page);
  const { picture, player } = await state(page);
  const { mech } = picture.fight;
  expect(player.pips).toBeLessThan(3);
  // The stage draws the mech where it is, covered in the hit colour (the
  // flash is at most 0.85 of the way: the model keeps some of its own look).
  expect(mech.visible).toBe(true);
  expect(mech.flash).toBeGreaterThan(0.2);
  expect(mech.flash).toBeLessThanOrEqual(0.85);
  // The click on the toggle started the sound, so the hit was heard.
  expect((await state(page)).sound.played.hurt).toBeGreaterThan(0);
  // No more hits, so the flash can be seen to fade.
  await toggle.check();
  await unfreeze(page);

  // It fades out, and is gone once the time is up.
  await expect.poll(async () => (await fightOf(page)).mech.flash).toBe(0);
  expect(errors).toEqual([]);
});
