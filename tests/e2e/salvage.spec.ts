import { expect, test, type Page } from 'playwright/test';
import parts from '../../src/data/parts.json' with { type: 'json' };
import { SLOT_KIND } from '../../src/sim/build';
import {
  bayClosed,
  bayUp,
  bayOf,
  browseOrder,
  dropAtFeet,
  expectWords,
  nameOf,
  openBay,
  openBayOnDrop,
  pressAndWait,
} from './bay';
import { quietRoom, start, state, tuning, viewToPage, waitSteps } from './game';

const poll = <T>(read: () => Promise<T>) => expect.poll(read, { timeout: 15_000, intervals: [50] });

/** The kind of part a slot takes, as parts.json names it. */
const kindOf = (partId: string) => parts.find((part) => part.id === partId)!.slot;

test('E on a part opens the bay, the game waits in it, and Esc, E or the button close it', async ({
  page,
}) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  const bay = bayOf(page);

  // Closed, the bay's words are out of the page, and the stage shows the fight.
  await expect(bay.close).toHaveCount(0);
  expect((await state(page)).picture.showing).toBe('fight');
  expect((await state(page)).refit).toBeNull();

  // Standing on a part, E opens it. The stage shows the floor part, and the
  // camera zooms in on the mech.
  const id = await dropAtFeet(page);
  await poll(async () => (await state(page)).picture.fight.salvage).toBe(1);
  await page.keyboard.press('KeyE');
  await poll(async () => (await state(page)).refit?.salvageId).toBe(id);
  await poll(async () => (await state(page)).camera.zoom).toBe(tuning.refit.zoom);
  await bayUp(page);

  // The fight fades to black, and the bay's picture is all there is: the
  // HUD layer is hidden and the stage is at full strength again.
  await expect(page.locator('#game')).toHaveCSS('opacity', '0');
  await expect(page.locator('#stage')).toHaveCSS('opacity', '1');
  await expect(bay.close).toBeVisible();
  const opened = await state(page);
  const item = opened.salvage.find((salvage) => salvage.id === id)!;
  await expect(bay.name).toHaveText(nameOf(item.partId));
  // A slot that takes the part is picked.
  expect(SLOT_KIND[opened.refit!.selected]).toBe(kindOf(item.partId));

  // Nothing in the room moves while it is open: not on a walking key, not on
  // a dash, and the dash stays charged.
  await page.keyboard.down('KeyD');
  await page.keyboard.press('Space');
  const during = await waitSteps(page, 20);
  await page.keyboard.up('KeyD');
  expect(during.tick).toBeGreaterThan(opened.tick);
  expect([during.player.x, during.player.y]).toEqual([opened.player.x, opened.player.y]);
  expect(during.player.dashCharge).toBe(1);
  expect(during.build).toEqual(opened.build);
  expect(during.salvage).toEqual(opened.salvage);
  expect(during.picture.fight.salvage).toBe(1);

  // Esc closes it: the game waits for the camera, then plays on.
  await page.keyboard.press('Escape');
  await poll(async () => (await state(page)).refit?.closing).toBe(true);
  await bayClosed(page);
  const left = await state(page);
  expect(left.camera.zoom).toBe(1);
  expect(left.build).toEqual(opened.build);
  expect(left.salvage.map((salvage) => salvage.id)).toEqual([id]);
  await expect(page.locator('#game')).toHaveCSS('opacity', '1');

  // E again opens it, and the button closes it.
  await openBay(page);
  await bay.close.click();
  await bayClosed(page);
  expect((await state(page)).build).toEqual(opened.build);

  // E opens it, and E closes it too.
  await openBay(page);
  await page.keyboard.press('KeyE');
  await bayClosed(page);
  expect((await state(page)).salvage.map((salvage) => salvage.id)).toEqual([id]);
  expect(errors).toEqual([]);
});

test('with nothing in reach, E does not open the bay', async ({ page }) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  await page.keyboard.press('KeyE');
  await waitSteps(page, 10);
  expect((await state(page)).refit).toBeNull();
  await expect(bayOf(page).close).toHaveCount(0);
  expect(errors).toEqual([]);
});

/** Presses a key and checks every word the bay then says. */
async function pressAndCheck(page: Page, key: string): Promise<void> {
  await pressAndWait(page, key, await state(page));
  await expectWords(page);
}

test('the bay is browsed by arrows, number keys, clicks and its arrows, and its words match the state', async ({
  page,
}) => {
  // Many presses, each with all of the bay's words read after it.
  test.setTimeout(120_000);
  const errors = await start(page, '&debug=1');
  // A second arm, so that taking arms out leaves two on the floor.
  await page.getByLabel('build.rightArm').selectOption('beam-cutter');
  await expect.poll(async () => (await state(page)).build.rightArm).toBe('beam-cutter');
  await openBayOnDrop(page);
  const bay = bayOf(page);
  await expectWords(page);

  // A number key picks a slot: the right arm's fitted part is shown.
  await pressAndCheck(page, 'Digit4');
  let now = await state(page);
  expect(now.refit).toMatchObject({ selected: 'rightArm', salvageId: null });
  await expect(bay.name).toHaveText('Beam cutter');

  // Down and up step through the slots, and wrap round the ends.
  await pressAndCheck(page, 'ArrowDown');
  expect((await state(page)).refit?.selected).toBe('head');
  await pressAndCheck(page, 'KeyS');
  expect((await state(page)).refit?.selected).toBe('back');
  await pressAndCheck(page, 'ArrowDown');
  expect((await state(page)).refit?.selected).toBe('core');
  await pressAndCheck(page, 'ArrowUp');
  expect((await state(page)).refit?.selected).toBe('back');

  // Take both arms out, so that the floor holds them for the arm slots.
  await pressAndCheck(page, 'Digit4');
  await pressAndCheck(page, 'KeyX');
  await pressAndCheck(page, 'Digit3');
  await pressAndCheck(page, 'KeyX');
  now = await state(page);
  expect([now.build.leftArm, now.build.rightArm]).toEqual([null, null]);
  const onFloor = now.salvage.filter((salvage) => kindOf(salvage.partId) === 'arm');
  expect(onFloor.length).toBeGreaterThanOrEqual(2);

  // An empty slot shows the floor's arms one after another, round and round.
  await pressAndCheck(page, 'Digit4');
  now = await state(page);
  const order = browseOrder(now);
  expect(order).toEqual(onFloor.map((salvage) => salvage.id));
  expect(now.refit?.salvageId).toBe(order[0]);
  for (let step = 1; step <= order.length; step++) {
    await pressAndCheck(page, 'ArrowRight');
    expect((await state(page)).refit?.salvageId, `forward ${step}`).toBe(
      order[step % order.length],
    );
  }
  await pressAndCheck(page, 'ArrowLeft');
  expect((await state(page)).refit?.salvageId).toBe(order.at(-1));
  await pressAndCheck(page, 'KeyA');
  expect((await state(page)).refit?.salvageId).toBe(order.at(-2));

  // The bay's own arrows do the same.
  await bay.next.click();
  await expect.poll(async () => (await state(page)).refit?.salvageId).toBe(order.at(-1));
  await bay.previous.click();
  await expect.poll(async () => (await state(page)).refit?.salvageId).toBe(order.at(-2));
  await expectWords(page);

  // The number key of the slot already picked shows its next part.
  const before = (await state(page)).refit?.salvageId;
  await pressAndCheck(page, 'Digit4');
  expect((await state(page)).refit?.salvageId).toBe(
    order[(order.indexOf(before!) + 1) % order.length],
  );

  // A click on another slot picks it; a click on the picked one does not move.
  await bay.slot(2).click();
  await expect.poll(async () => (await state(page)).refit?.selected).toBe('leftArm');
  await expectWords(page);
  const picked = await state(page);
  await bay.slot(2).click();
  await waitSteps(page, 6);
  expect((await state(page)).refit).toEqual(picked.refit);

  // Closing leaves the build as the removals made it.
  await page.keyboard.press('Escape');
  await bayClosed(page);
  expect((await state(page)).build.leftArm).toBeNull();
  expect(errors).toEqual([]);
});

test('clicks inside the bay do not fire the guns', async ({ page }) => {
  const errors = await start(page, '&debug=1');
  await openBayOnDrop(page);
  const bay = bayOf(page);
  const before = await state(page);
  expect(before.weapon.sinceShot).toBeNull();
  expect(before.mech.guns.leftArm).not.toBeNull();

  // On the empty middle, where you drag to turn the mech, and on buttons.
  const middle = await viewToPage(page, tuning.view.width / 2, tuning.view.height / 2);
  await page.mouse.click(middle.x, middle.y);
  await page.mouse.click(middle.x, middle.y, { clickCount: 2 });
  await bay.slot(5).click();
  await bay.next.click({ force: true });
  await bay.equip.click({ force: true });
  const inside = await waitSteps(page, 20);
  expect(inside.weapon.sinceShot).toBeNull();
  expect(inside.bullets.player).toBe(0);

  // Nor is a click's press kept to fire once the game is back.
  await page.keyboard.press('Escape');
  await bayClosed(page);
  const after = await waitSteps(page, 20);
  expect(after.weapon.sinceShot).toBeNull();
  expect(after.bullets.player).toBe(0);
  expect(errors).toEqual([]);
});
