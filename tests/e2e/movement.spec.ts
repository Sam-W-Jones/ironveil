import { expect, test, type Page } from 'playwright/test';
import type { TestState } from '../../src/game/testHook';
import { STEPS_PER_SECOND } from '../../src/sim/time';
import { quietRoom, sendKeys, start, state, toPage, tuning, waitSteps } from './game';

/** How far the mech moved in the last step. */
const lastStep = ({ player }: TestState) => ({
  x: player.x - player.prevX,
  y: player.y - player.prevY,
});

/**
 * How far, in radians, the mech's aim is from the point under the pointer as
 * the camera now shows it.
 */
async function aimMiss(page: Page, pointer: { x: number; y: number }): Promise<number> {
  const { player, camera } = await state(page);
  const box = await page.locator('#game canvas').boundingBox();
  if (!box) throw new Error('no canvas');
  const x = camera.scrollX + ((pointer.x - box.x) * camera.width) / box.width;
  const y = camera.scrollY + ((pointer.y - box.y) * camera.height) / box.height;
  const miss = player.aim - Math.atan2(y - player.y, x - player.x);
  return Math.abs(Math.atan2(Math.sin(miss), Math.cos(miss)));
}

test('the mech moves at full speed, stops at once, and is no faster on a diagonal', async ({
  page,
}) => {
  const errors = await start(page);
  // The starting legs' speed, in pixels per step.
  const PER_STEP = (await state(page)).mech.player.moveSpeed / STEPS_PER_SECOND;
  // Each check reads one step taken while keys are held. From the start
  // point the floor is open for a long way up-left and right, so a slow test
  // machine that runs extra steps cannot reach a wall or cover.

  // Both keys go down in the same instant, so no step sees only one of them.
  await sendKeys(page, 'keydown', ['ArrowUp', 'ArrowLeft']);
  const diagonal = lastStep(await waitSteps(page, 3));
  await sendKeys(page, 'keyup', ['ArrowUp', 'ArrowLeft']);
  expect(diagonal.x).toBeCloseTo(-PER_STEP / Math.SQRT2, 9);
  expect(diagonal.y).toBeCloseTo(-PER_STEP / Math.SQRT2, 9);

  await page.keyboard.down('KeyD');
  const right = lastStep(await waitSteps(page, 3));
  await page.keyboard.up('KeyD');
  expect(right.x).toBeCloseTo(PER_STEP, 9);
  expect(right.y).toBe(0);

  // Nothing moves once the keys are up.
  await waitSteps(page, 2);
  expect(lastStep(await waitSteps(page, 5))).toEqual({ x: 0, y: 0 });

  expect(errors).toEqual([]);
});

test('the mech aims at the pointer, even off the canvas, and the camera leans toward it', async ({
  page,
}) => {
  const errors = await start(page, '&debug=1');
  const { player } = await state(page);

  // The aim follows the point under the pointer as the view now shows it.
  // The view leans as the pointer moves, so that point shifts until the lean
  // settles, and the aim must follow it.
  const aimAt = async (pointer: { x: number; y: number }): Promise<void> => {
    await page.mouse.move(pointer.x, pointer.y);
    await expect.poll(() => aimMiss(page, pointer), { timeout: 15_000 }).toBeLessThan(0.01);
  };

  // Right of the mech, then above it.
  await aimAt(await toPage(page, player.x + 150, player.y));
  expect((await state(page)).player.aim).toBeCloseTo(0, 0);
  await aimAt(await toPage(page, player.x, player.y - 150));
  expect((await state(page)).player.aim).toBeCloseTo(-Math.PI / 2, 0);

  // Over the debug panel, to the right of the canvas.
  const panel = await page.locator('#debug-panel').boundingBox();
  if (!panel) throw new Error('no panel');
  await aimAt({ x: panel.x + panel.width / 2, y: (await toPage(page, 0, player.y)).y });
  expect((await state(page)).player.aim).toBeCloseTo(0, 0);

  // The camera leans toward the pointer by a share of its distance from the
  // middle of the view, up to a cap. Level with the middle, the lean is all
  // sideways. (The start point is far enough from the room's sides that the
  // camera's bounds do not cut the lean short.)
  const canvas = await page.locator('#game canvas').boundingBox();
  if (!canvas) throw new Error('no canvas');
  const middleY = canvas.y + canvas.height / 2;
  const lean = async () => {
    const { camera } = await state(page);
    return camera.scrollX + camera.width / 2 - player.x;
  };
  const expectedLean = async (pageX: number) => {
    const { camera } = await state(page);
    const offset = ((pageX - canvas.x) * camera.width) / canvas.width - camera.width / 2;
    const { lean: share, leanMax } = tuning.camera;
    return Math.max(-leanMax, Math.min(leanMax, offset * share));
  };
  const rightX = panel.x + panel.width / 2;
  await page.mouse.move(rightX, middleY);
  await expect.poll(lean, { timeout: 15_000 }).toBeCloseTo(await expectedLean(rightX), 0);

  // And left, across the canvas.
  const leftX = canvas.x + 1;
  await page.mouse.move(leftX, middleY);
  await expect.poll(lean, { timeout: 15_000 }).toBeCloseTo(await expectedLean(leftX), 0);

  expect(errors).toEqual([]);
});

test('keys meant for the debug panel, or let go in the background, do not move the mech', async ({
  page,
}) => {
  const errors = await start(page, '&debug=1');

  // Arrow keys in a focused slider move the slider only.
  const before = await state(page);
  await page.getByLabel('room.gridSpacing').focus();
  await page.keyboard.down('ArrowLeft');
  const during = await waitSteps(page, 10);
  await page.keyboard.up('ArrowLeft');
  expect(during.player).toEqual(before.player);
  await page.locator('#game canvas').click();

  // A key held as the window loses focus counts as let go, even though its
  // release is never reported.
  await page.keyboard.down('KeyD');
  await waitSteps(page, 5);
  await page.evaluate(() => {
    window.dispatchEvent(new Event('blur'));
    window.dispatchEvent(new Event('focus'));
  });
  const refocused = await waitSteps(page, 2);
  const later = await waitSteps(page, 10);
  await page.keyboard.up('KeyD');
  expect(later.player.x).toBe(refocused.player.x);

  // On a Mac, a key let go while Cmd is down never reports it either, so
  // letting go of Cmd lets go of every key.
  await page.keyboard.down('KeyD');
  await waitSteps(page, 5);
  await page.keyboard.down('Meta');
  await page.keyboard.up('Meta');
  const afterCmd = await waitSteps(page, 2);
  const stillLater = await waitSteps(page, 10);
  await page.keyboard.up('KeyD');
  expect(stillLater.player.x).toBe(afterCmd.player.x);

  // Keys typed into a number box are for the box.
  const panel = page.locator('#debug-panel');
  await panel.getByText('room.json', { exact: true }).click();
  const beforeTyping = await state(page);
  await panel.getByLabel('test-room.cover.2.x').focus();
  await page.keyboard.down('KeyD');
  const typing = await waitSteps(page, 10);
  await page.keyboard.up('KeyD');
  // Only the position: the click above moved the pointer, which turns the aim.
  expect(typing.player).toMatchObject({ x: beforeTyping.player.x, y: beforeTyping.player.y });

  // After a click on the panel that leaves no box focused, the arrow keys
  // move the mech and do not also scroll the panel, which room.json has
  // made long enough to scroll.
  await panel.locator('.status').click();
  const scrolled = await panel.evaluate((element) => element.scrollTop);
  const roomToScroll = await panel.evaluate((e) => e.scrollHeight - e.clientHeight - e.scrollTop);
  expect(roomToScroll).toBeGreaterThan(0);
  const beforeArrow = await state(page);
  await page.keyboard.down('ArrowDown');
  const arrowing = await waitSteps(page, 10);
  await page.keyboard.up('ArrowDown');
  expect(arrowing.player.y).toBeGreaterThan(beforeArrow.player.y);
  expect(await panel.evaluate((element) => element.scrollTop)).toBe(scrolled);

  expect(errors).toEqual([]);
});

test('a canvas squeezed to nothing leaves the aim and the camera working', async ({ page }) => {
  const errors = await start(page, '&debug=1');
  const size = page.viewportSize();
  if (!size) throw new Error('no viewport');

  // The debug panel is wider than this window, so the canvas has no size.
  await page.mouse.move(100, 100);
  await page.setViewportSize({ width: 300, height: size.height });
  await expect.poll(async () => (await page.locator('#game canvas').boundingBox())?.width).toBe(0);
  await page.mouse.move(150, 120);
  await waitSteps(page, 5);

  await page.setViewportSize(size);
  const { player } = await state(page);
  const pointer = await toPage(page, player.x + 150, player.y);
  await page.mouse.move(pointer.x, pointer.y);
  await expect.poll(() => aimMiss(page, pointer), { timeout: 15_000 }).toBeLessThan(0.01);
  const { camera } = await state(page);
  expect(Number.isFinite(camera.scrollX) && Number.isFinite(camera.scrollY)).toBe(true);

  expect(errors).toEqual([]);
});

test('hover legs glide on after the key is let go, then come to a stop', async ({ page }) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  await page.getByLabel('build.legs').selectOption('hover-legs');
  await expect.poll(async () => (await state(page)).build.legs).toBe('hover-legs');

  // Full speed takes 300 ms, 18 steps.
  await page.keyboard.down('KeyD');
  const held = lastStep(await waitSteps(page, 30));
  await page.keyboard.up('KeyD');
  expect(held.x).toBeCloseTo((await state(page)).mech.player.moveSpeed / STEPS_PER_SECOND, 9);
  // Still moving after the key is up, and slowing.
  const gliding = lastStep(await waitSteps(page, 2));
  expect(gliding.x).toBeGreaterThan(0);
  expect(gliding.x).toBeLessThan(held.x);
  // Stopped within 450 ms, 27 steps.
  expect(lastStep(await waitSteps(page, 30)).x).toBe(0);
  expect(errors).toEqual([]);
});
