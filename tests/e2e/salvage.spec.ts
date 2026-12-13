import { expect, test, type Page } from 'playwright/test';
import parts from '../../src/data/parts.json' with { type: 'json' };
import { slotBox } from '../../src/game/refitLayout';
import {
  colourAt,
  freeze,
  near,
  quietRoom,
  rgb,
  start,
  state,
  toPage,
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

/** Clicks the middle of a slot's box on the refit screen. */
async function clickBox(page: Page, slot: (typeof SLOTS)[number]): Promise<void> {
  const box = slotBox(slot, tuning.refit, tuning.view);
  const at = await viewToPage(page, box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.click(at.x, at.y);
}

test('E on a part opens the refit screen, a pick and Enter fit it, and Esc leaves it', async ({
  page,
}) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);

  // Open: the screen dims the game and the HUD, and the game waits.
  const id = await dropAtFeet(page);
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await state(page)).refit?.salvageId).toBe(id);
  // The camera zooms in on the mech.
  await expect.poll(async () => (await state(page)).camera.zoom).toBe(tuning.refit.zoom);
  await freeze(page);
  expect(near(await dashBarColour(page), rgb(tuning.hud.dashReadyColor))).toBe(false);
  await unfreeze(page);
  const opened = await state(page);
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(300);
  await page.keyboard.up('KeyD');
  expect((await state(page)).player.x).toBe(opened.player.x);

  // A click on a slot's box picks it, without fitting: here the back,
  // unless the part is a back part, then the head.
  const item = opened.salvage.find((salvage) => salvage.id === id)!;
  const kind = parts.find((part) => part.id === item.partId)!.slot;
  const other = kind === 'back' ? 'head' : 'back';
  await clickBox(page, other);
  await expect.poll(async () => (await state(page)).refit?.selected).toBe(other);
  expect((await state(page)).build).toEqual(opened.build);

  // Its number key picks the first slot that takes it, and Enter fits it.
  const slot = SLOTS.find((name) => KIND[name] === kind)!;
  const replaced = opened.build[slot];
  await page.keyboard.press(`Digit${SLOTS.indexOf(slot) + 1}`);
  await expect.poll(async () => (await state(page)).refit?.selected).toBe(slot);
  expect((await state(page)).build).toEqual(opened.build);
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await state(page)).refit?.closing).toBe(true);
  // It closes once the part has slid on and the camera has zoomed out.
  await expect.poll(async () => (await state(page)).refit).toBeNull();
  const fitted = await state(page);
  expect(fitted.camera.zoom).toBe(1);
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
  const poll = <T>(read: () => Promise<T>) =>
    expect.poll(read, { timeout: 15_000, intervals: [50] });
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

  // It dropped one part where it died.
  const dead = await state(page);
  expect(dead.salvage).toHaveLength(1);
  const drop = dead.salvage[0]!;
  await walkTo(page, drop.x, drop.y, tuning.salvage.reach / 2);

  // E opens the refit on it with a slot that takes it picked, and Enter fits it there.
  await page.keyboard.press('KeyE');
  await poll(async () => (await state(page)).refit?.salvageId).toBe(drop.id);
  const opened = await state(page);
  const slot = opened.refit?.selected;
  if (!slot) throw new Error('no slot picked');
  const kind = parts.find((part) => part.id === drop.partId)!.slot;
  expect(KIND[slot]).toBe(kind);
  await page.keyboard.press('Enter');
  await poll(async () => (await state(page)).refit).toBeNull();
  const fitted = await state(page);
  expect(fitted.build[slot]).toBe(drop.partId);
  // The part it replaced, if any, now lies on the floor instead.
  const replaced = opened.build[slot];
  expect(fitted.salvage.map((item) => item.partId)).toEqual(replaced === null ? [] : [replaced]);
  expect(errors).toEqual([]);
});
