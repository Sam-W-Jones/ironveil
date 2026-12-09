import { expect, test, type Page } from 'playwright/test';
import type { TestState } from '../../src/game/testHook';
import {
  colourAt,
  freeze,
  near,
  quietRoom,
  rgb,
  sendKeys,
  start,
  state,
  toPage,
  tuning,
  unfreeze,
  viewToPage,
  waitSteps,
} from './game';

const poll = <T>(read: () => Promise<T>) => expect.poll(read, { timeout: 15_000, intervals: [50] });

type Point = { x: number; y: number };

/**
 * Points the gun straight right, along open floor, and holds the left
 * button. Returns the aim point: the point in the room under the pointer.
 */
async function holdFireRight(page: Page): Promise<Point> {
  const { player } = await state(page);
  const pointer = await toPage(page, player.x + 200, player.y);
  await page.mouse.move(pointer.x, pointer.y);
  await poll(async () => Math.abs((await state(page)).player.aim)).toBeLessThan(0.01);
  // The camera leans toward the pointer, which moves the point under it.
  // Fire once it has settled, so every shot heads for the same point.
  const scrollX = async () => (await state(page)).camera.scrollX;
  let last = await scrollX();
  await poll(async () => {
    const [before, now] = [last, await scrollX()];
    last = now;
    return Math.abs(now - before);
  }).toBeLessThan(0.01);
  await page.mouse.down();
  const { camera } = await state(page);
  const box = (await page.locator('#game canvas').boundingBox())!;
  return {
    x: camera.scrollX + ((pointer.x - box.x) * tuning.view.width) / box.width,
    y: camera.scrollY + ((pointer.y - box.y) * tuning.view.height) / box.height,
  };
}

/** How far `p` is from the line through `a` and `b`. */
const offLine = (p: Point, a: Point, b: Point) =>
  Math.abs((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) /
  Math.hypot(b.x - a.x, b.y - a.y);

/** The colour at a point on the heat bar, `along` px from its left end. */
async function heatBarAt(page: Page, along: number): Promise<number[]> {
  const { margin, dashHeight, barGap, heatHeight } = tuning.hud;
  const y = tuning.view.height - margin - dashHeight - barGap - heatHeight / 2;
  return colourAt(page, await viewToPage(page, margin + along, y));
}

test('holding the left button fires cyan bullets toward the aim, and fills the heat bar', async ({
  page,
}) => {
  const errors = await start(page);
  const aim = await holdFireRight(page);
  await waitSteps(page, 20);
  await freeze(page);
  const { player, bullets, weapon } = await state(page);
  await page.mouse.up();

  expect(bullets.player).toBeGreaterThanOrEqual(2);
  expect(bullets.enemy).toBe(0);
  expect(weapon.heat).toBeGreaterThan(0);
  // Each shot flies from the left arm, above the centre, toward the aim
  // point to the right. The pointer sits on whole page pixels, so the aim
  // may be off by a hair.
  const mount = { x: player.x, y: player.y - tuning.arms.spread };
  expect(aim.x).toBeGreaterThan(player.x + 150);
  expect(Math.abs(aim.y - player.y)).toBeLessThan(2);
  for (const shot of bullets.firstPlayer) {
    expect(offLine(shot, mount, aim)).toBeLessThan(2);
    expect(shot.x).toBeGreaterThan(player.x + 20);
  }

  // A shot clear of the mech is drawn somewhere on its last step's path, and
  // the core is wider than the gaps between these points along it.
  // The starting core draws a body 32 px across.
  const shot = bullets.firstPlayer.find((b) => b.prevX > player.x + 64);
  if (!shot) throw new Error('no shot clear of the mech');
  const cyan = rgb(tuning.bullets.playerColor);
  const along = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
    x: shot.prevX + (shot.x - shot.prevX) * t,
    y: shot.prevY + (shot.y - shot.prevY) * t,
  }));
  const colours = await Promise.all(
    along.map(async (at) => colourAt(page, await toPage(page, at.x, at.y))),
  );
  expect(colours.some((colour) => near(colour, cyan))).toBe(true);

  // The heat bar has filled a little from the left, in the heat colour.
  expect(near(await heatBarAt(page, 1), rgb(tuning.hud.heatColor))).toBe(true);
  expect(near(await heatBarAt(page, tuning.hud.heatWidth - 2), rgb(tuning.hud.trackColor))).toBe(
    true,
  );
  expect(errors).toEqual([]);
});

test('overheating locks the gun for a while, but never the legs', async ({ page }) => {
  const errors = await start(page, '&debug=1');
  // This test runs for several seconds: long enough for a Husk to put you down.
  await quietRoom(page);
  // A long lockout, so it is still on after the checks below on a slow machine.
  await page.getByLabel('heat.lockoutMs').fill('3000');
  await holdFireRight(page);
  await poll(async () => (await state(page)).weapon.overheated).toBe(true);
  await freeze(page);
  const locked: TestState = await state(page);
  // The bar turns the overheat colour while the heat drains.
  expect(near(await heatBarAt(page, 1), rgb(tuning.hud.overheatColor))).toBe(true);

  // Still holding the trigger, walk right.
  await unfreeze(page);
  await page.mouse.up();
  await page.mouse.down();
  await sendKeys(page, 'keydown', ['KeyD']);
  const walking = await waitSteps(page, 10);
  await sendKeys(page, 'keyup', ['KeyD']);
  expect(walking.player.x).toBeGreaterThan(locked.player.x + 10);
  // Not one shot since the overheat.
  expect(walking.weapon.overheated).toBe(true);
  expect(walking.weapon.sinceShot).toBeGreaterThanOrEqual((locked.weapon.sinceShot ?? 0) + 10);

  // Once the lockout ends, the held trigger fires again.
  await poll(async () => (await state(page)).weapon.overheated).toBe(false);
  await poll(async () => (await state(page)).weapon.sinceShot ?? 99).toBeLessThan(8);
  await page.mouse.up();
  expect(errors).toEqual([]);
});
