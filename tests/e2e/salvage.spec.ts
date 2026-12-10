import { expect, test, type Page } from 'playwright/test';
import parts from '../../src/data/parts.json' with { type: 'json' };
import {
  colourAt,
  freeze,
  near,
  quietRoom,
  rgb,
  start,
  state,
  tuning,
  unfreeze,
  viewToPage,
} from './game';

const SLOTS = ['core', 'legs', 'leftArm', 'rightArm', 'head', 'back'] as const;
const KIND = {
  core: 'core',
  legs: 'legs',
  leftArm: 'arm',
  rightArm: 'arm',
  head: 'head',
  back: 'back',
};

/** The colour in the middle of the dash bar, bottom left of the HUD. */
async function dashBarColour(page: Page): Promise<number[]> {
  const { margin, dashWidth, dashHeight } = tuning.hud;
  const y = tuning.view.height - margin - dashHeight / 2;
  return colourAt(page, await viewToPage(page, margin + dashWidth / 2, y));
}

/** Drops a part at your feet from the panel, and returns its id on the floor. */
async function dropAtFeet(page: Page): Promise<number> {
  const before = (await state(page)).salvage.length;
  await page.getByRole('button', { name: 'Drop part' }).click();
  await expect.poll(async () => (await state(page)).salvage.length).toBe(before + 1);
  return (await state(page)).salvage.at(-1)!.id;
}

test('E on a part opens the refit screen, a slot key fits it, and Esc leaves it', async ({
  page,
}) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);

  // Open: the screen dims the game and the HUD, and the game waits.
  const id = await dropAtFeet(page);
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await state(page)).refit).toBe(id);
  await freeze(page);
  expect(near(await dashBarColour(page), rgb(tuning.hud.dashReadyColor))).toBe(false);
  await unfreeze(page);
  const opened = await state(page);
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(300);
  await page.keyboard.up('KeyD');
  expect((await state(page)).player.x).toBe(opened.player.x);

  // Fit it in the first slot that takes it, with that slot's number key.
  const item = opened.salvage.find((salvage) => salvage.id === id)!;
  const kind = parts.find((part) => part.id === item.partId)!.slot;
  const slot = SLOTS.find((name) => KIND[name] === kind)!;
  const replaced = opened.build[slot];
  await page.keyboard.press(`Digit${SLOTS.indexOf(slot) + 1}`);
  await expect.poll(async () => (await state(page)).refit).toBeNull();
  const fitted = await state(page);
  expect(fitted.build[slot]).toBe(item.partId);
  // The part it replaced, if any, lies where you stand.
  expect(fitted.salvage.map((salvage) => salvage.partId)).toEqual(
    replaced === null ? [] : [replaced],
  );

  // Esc leaves without fitting, and the part stays on the floor.
  const second = await dropAtFeet(page);
  const build = (await state(page)).build;
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await state(page)).refit).not.toBeNull();
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await state(page)).refit).toBeNull();
  const left = await state(page);
  expect(left.build).toEqual(build);
  expect(left.salvage.map((salvage) => salvage.id)).toContain(second);
  expect(errors).toEqual([]);
});
