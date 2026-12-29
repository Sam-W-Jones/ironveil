import { expect, test, type Page } from 'playwright/test';
import parts from '../../src/data/parts.json' with { type: 'json' };
import { SLOT_KIND } from '../../src/sim/build';
import {
  bayClosed,
  bayOf,
  bayUp,
  browseTo,
  expectWords,
  nameOf,
  openBayOnDrop,
  pressAndWait,
} from './bay';
import { openContent, quietRoom, start, state, toPage, tuning, waitSteps } from './game';

const poll = <T>(read: () => Promise<T>) => expect.poll(read, { timeout: 15_000, intervals: [50] });

/** The arms the room has on the floor, and the fitted ones removed: a bay open with two spare arms. */
async function twoSpareArms(page: Page): Promise<{ scattergun: number; autocannon: number }> {
  await page.getByLabel('build.rightArm').selectOption('scattergun');
  await poll(async () => (await state(page)).build.rightArm).toBe('scattergun');
  await openBayOnDrop(page);
  // Taking a part out puts it on the floor and shows it.
  await pressAndWait(page, 'Digit4', await state(page));
  await pressAndWait(page, 'KeyX', await state(page));
  const scattergun = (await state(page)).refit!.salvageId!;
  await pressAndWait(page, 'Digit3', await state(page));
  await pressAndWait(page, 'KeyX', await state(page));
  const autocannon = (await state(page)).refit!.salvageId!;
  const now = await state(page);
  expect(now.salvage.find((item) => item.id === scattergun)?.partId).toBe('scattergun');
  expect(now.salvage.find((item) => item.id === autocannon)?.partId).toBe('autocannon');
  expect([now.build.leftArm, now.build.rightArm]).toEqual([null, null]);
  return { scattergun, autocannon };
}

test('Enter fits the part shown, the bay stays open on it, and the part it replaces lands on the floor', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors = await start(page, '&debug=1');
  const { scattergun, autocannon } = await twoSpareArms(page);
  const bay = bayOf(page);

  // Into the empty right arm: it comes off the floor and stays in the bay.
  await pressAndWait(page, 'Digit4', await state(page));
  await browseTo(page, scattergun);
  await expectWords(page);
  await pressAndWait(page, 'Enter', await state(page));
  let now = await state(page);
  expect(now.build.rightArm).toBe('scattergun');
  expect(now.refit).toMatchObject({ selected: 'rightArm', salvageId: null, closing: false });
  expect(now.salvage.map((item) => item.id)).not.toContain(scattergun);
  expect(now.mech.guns.rightArm?.patternId).toBe('scattergun');
  await expectWords(page);
  await expect(bay.name).toHaveText('Scattergun');
  await expect(bay.equip).toHaveText('EQUIPPED');
  await expect(bay.equip).toBeDisabled();
  // A second Enter changes nothing: the part is already fitted.
  const fitted = now;
  await page.keyboard.press('Enter');
  const same = await waitSteps(page, 8);
  expect(same.build).toEqual(fitted.build);
  expect(same.salvage).toEqual(fitted.salvage);

  // Over the part in that slot: the scattergun goes where you stand, and
  // the bay shows the autocannon fitted, still open.
  await browseTo(page, autocannon);
  await expectWords(page);
  await expect(bay.note).toHaveText('Replaces Scattergun');
  await pressAndWait(page, 'Enter', await state(page));
  now = await state(page);
  expect(now.build.rightArm).toBe('autocannon');
  expect(now.refit).toMatchObject({ selected: 'rightArm', salvageId: null, closing: false });
  const dropped = now.salvage.find((item) => item.partId === 'scattergun');
  expect(dropped, 'the scattergun it replaced').toBeDefined();
  expect([dropped?.x, dropped?.y]).toEqual([now.player.x, now.player.y]);
  expect(now.salvage.map((item) => item.id)).not.toContain(autocannon);
  await expectWords(page);

  // The replaced part can be browsed to and fitted again.
  await browseTo(page, dropped!.id);
  await pressAndWait(page, 'Enter', await state(page));
  expect((await state(page)).build.rightArm).toBe('scattergun');

  // Esc ends it, with the build as the last Enter left it.
  await page.keyboard.press('Escape');
  await bayClosed(page);
  const left = await state(page);
  expect(left.build.rightArm).toBe('scattergun');
  expect(left.salvage.map((item) => item.partId)).toContain('autocannon');
  // Back in the fight, the stage shows exactly the parts on the floor.
  await poll(async () => (await state(page)).picture.fight.salvage).toBe(left.salvage.length);
  expect(errors).toEqual([]);
});

test('the EQUIP button fits the part shown, and Remove takes an optional part out', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors = await start(page, '&debug=1');
  const { scattergun } = await twoSpareArms(page);
  const bay = bayOf(page);
  await pressAndWait(page, 'Digit4', await state(page));
  await browseTo(page, scattergun);

  // A click on EQUIP does what Enter does.
  await bay.equip.click();
  await poll(async () => (await state(page)).build.rightArm).toBe('scattergun');
  let now = await state(page);
  expect(now.refit).toMatchObject({ selected: 'rightArm', salvageId: null, closing: false });
  expect(now.salvage.map((item) => item.id)).not.toContain(scattergun);
  await expectWords(page);

  // Remove takes it out again: it lies at your feet and the bay shows it.
  await bay.remove.click();
  await poll(async () => (await state(page)).build.rightArm).toBeNull();
  now = await state(page);
  const out = now.salvage.at(-1)!;
  expect(out.partId).toBe('scattergun');
  expect([out.x, out.y]).toEqual([now.player.x, now.player.y]);
  expect(now.refit?.salvageId).toBe(out.id);
  expect(now.mech.guns.rightArm).toBeNull();
  await expectWords(page);

  // The core and legs have nothing to remove, and X leaves them alone.
  for (const [key, slot] of [
    ['Digit1', 'core'],
    ['Digit2', 'legs'],
  ] as const) {
    await pressAndWait(page, key, await state(page));
    await expect(bay.remove).toHaveCount(0);
    const before = await state(page);
    await page.keyboard.press('KeyX');
    const after = await waitSteps(page, 8);
    expect(after.build[slot]).toBe(before.build[slot]);
    expect(after.salvage).toEqual(before.salvage);
  }
  expect(errors).toEqual([]);
});

test('a part the power cannot carry is refused, with a note, until there is power for it', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors = await start(page, '&debug=1');
  await page.getByLabel('build.rightArm').selectOption('scattergun');
  await poll(async () => (await state(page)).build.rightArm).toBe('scattergun');
  await openBayOnDrop(page);
  const bay = bayOf(page);
  await pressAndWait(page, 'Digit4', await state(page));
  await pressAndWait(page, 'KeyX', await state(page));
  const id = (await state(page)).refit!.salvageId!;
  await expect(bay.equip).toBeEnabled();

  // The core now supplies 5: the legs and gun draw 4, and the scattergun
  // would make it 7, two over.
  await openContent(page, 'parts.json');
  await page.getByLabel('fission-core.powerSupply').fill('5');
  await page.locator('#debug-panel .status').click();
  await poll(async () => (await state(page)).mech.budget.powerSupply).toBe(5);
  await expectWords(page);
  await expect(bay.equip).toBeDisabled();
  await expect(bay.equip).toHaveText('EQUIP');
  await expect(bay.note).toHaveText('Needs 2 more power');

  // Neither Enter nor a click fits it.
  const refused = await state(page);
  await page.keyboard.press('Enter');
  await bay.equip.click({ force: true });
  const after = await waitSteps(page, 10);
  expect(after.build).toEqual(refused.build);
  expect(after.salvage).toEqual(refused.salvage);
  expect(after.refit).toEqual(refused.refit);

  // With the power back, the same part fits.
  await page.getByLabel('fission-core.powerSupply').fill('10');
  await page.locator('#debug-panel .status').click();
  await poll(async () => (await state(page)).mech.budget.powerSupply).toBe(10);
  await expectWords(page);
  await expect(bay.equip).toBeEnabled();
  await pressAndWait(page, 'Enter', await state(page));
  expect((await state(page)).build.rightArm).toBe('scattergun');
  expect((await state(page)).salvage.map((item) => item.id)).not.toContain(id);
  expect(errors).toEqual([]);
});

/** Holds the movement keys toward a point until the mech is within `close` of it. */
async function walkTo(page: Page, x: number, y: number, close: number): Promise<void> {
  const held = new Set<string>();
  const hold = async (key: string, on: boolean) => {
    if (on && !held.has(key)) await page.keyboard.down(key);
    if (!on && held.has(key)) await page.keyboard.up(key);
    if (on) held.add(key);
    else held.delete(key);
  };
  // Inside this on one axis, it stops moving along it.
  const still = close / 3;
  await expect
    .poll(
      async () => {
        const { player } = await state(page);
        const dx = x - player.x;
        const dy = y - player.y;
        const there = Math.hypot(dx, dy) < close;
        await hold('KeyD', !there && dx > still);
        await hold('KeyA', !there && dx < -still);
        await hold('KeyS', !there && dy > still);
        await hold('KeyW', !there && dy < -still);
        return there;
      },
      { timeout: 15_000, intervals: [50] },
    )
    .toBe(true);
}

test('a killed Husk drops a part, which you walk to and fit', async ({ page }) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  // Every kill drops a part, and E reaches it from a little way off.
  await page.getByLabel('salvage.dropChance', { exact: true }).fill('1');
  await page.getByLabel('salvage.reach', { exact: true }).fill('60');
  // Close, so no cover comes between you.
  await page.getByText('enemies.json', { exact: true }).click();
  await page.getByLabel('husk.preferredRange').fill('120');
  await page.getByRole('button', { name: 'Spawn enemy' }).click();
  await poll(async () => (await state(page)).enemies[0]?.active).toBe(true);

  // Hold the trigger, keeping the aim on it while it is in view, until it dies.
  let pressed = false;
  await poll(async () => {
    const { enemies, camera } = await state(page);
    const [husk] = enemies;
    const inView =
      husk !== undefined &&
      husk.x - husk.radius > camera.scrollX &&
      husk.y - husk.radius > camera.scrollY &&
      husk.x + husk.radius < camera.scrollX + camera.width &&
      husk.y + husk.radius < camera.scrollY + camera.height;
    if (husk && inView) {
      const aim = await toPage(page, husk.x, husk.y);
      await page.mouse.move(aim.x, aim.y);
      if (!pressed) await page.mouse.down();
      pressed = true;
    }
    return enemies.length;
  }).toBe(0);
  await page.mouse.up();

  // It dropped one part where it died, and the stage shows it lying there.
  const dead = await state(page);
  expect(dead.salvage).toHaveLength(1);
  const drop = dead.salvage[0]!;
  await poll(async () => (await state(page)).picture.fight.salvage).toBe(1);
  await walkTo(page, drop.x, drop.y, tuning.salvage.reach / 2);

  // E opens the bay on it with a slot that takes it picked, and Enter fits it there.
  await page.keyboard.press('KeyE');
  await poll(async () => (await state(page)).refit?.salvageId).toBe(drop.id);
  await bayUp(page);
  const opened = await state(page);
  const slot = opened.refit?.selected;
  if (!slot) throw new Error('no slot picked');
  const kind = parts.find((part) => part.id === drop.partId)!.slot;
  expect(SLOT_KIND[slot]).toBe(kind);
  await expect(bayOf(page).name).toHaveText(nameOf(drop.partId));
  await page.keyboard.press('Enter');
  await poll(async () => (await state(page)).build[slot]).toBe(drop.partId);
  // The bay stays open, showing the part now fitted.
  const fitted = await state(page);
  expect(fitted.refit).toMatchObject({ selected: slot, salvageId: null, closing: false });
  // The part it replaced, if any, now lies on the floor instead.
  const replaced = opened.build[slot];
  expect(fitted.salvage.map((item) => item.partId)).toEqual(replaced === null ? [] : [replaced]);
  await page.keyboard.press('Escape');
  await bayClosed(page);
  expect(errors).toEqual([]);
});
