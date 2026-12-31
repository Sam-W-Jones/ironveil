import { expect, test, type Page } from 'playwright/test';
import type { Side } from '../../src/sim/map';
import { open, openContent, state, waitSteps } from './game';
import { runState, untilRun, walkTo } from './run';

/** The doors of a room with a fight: shut as you come in, slammed in the picture and the sound, and open when it is won. */

const KEY: Record<Side, string> = { north: 'KeyW', south: 'KeyS', west: 'KeyA', east: 'KeyD' };

/** Goes out of the start room by its first door, and waits for the next room. */
async function walkIn(page: Page): Promise<Side> {
  const first = await runState(page);
  const { side, rect, to } = first.doors[0]!;
  const middle = { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
  const { player } = await state(page);
  const sideways = side === 'east' || side === 'west';
  await walkTo(page, sideways ? { x: player.x, y: middle.y } : { x: middle.x, y: player.y });
  await walkTo(page, middle, 8);
  await untilRun(page, 'in the next room', (run) => run.roomId === to && !run.moving);
  const { doors } = await runState(page);
  return doors.find((door) => door.cameBy)!.side;
}

const doorsAre = async (page: Page) => (await state(page)).picture.fight.fixtures.doors;

test('shuts the doors as you come in, and holds you in however you push', async ({ page }) => {
  test.slow();
  const errors = await open(page, 'seed=7&debug=1&quality=low');
  await page.locator('#game').click();
  await page.keyboard.press('KeyQ');
  const back = await walkIn(page);
  // Locked from the first moment you can move, though the fight has not begun.
  const now = await runState(page);
  expect(now.doors.every((door) => door.locked)).toBe(true);
  expect(now.kind).not.toBe('start');
  const there = now.roomId;
  // The bars meet, with a sound, and their light comes on.
  await expect
    .poll(async () => (await doorsAre(page)).map(({ shut, lit }) => [shut, lit]))
    .toEqual(now.doors.map(() => [1, true]));
  await expect.poll(async () => (await state(page)).sound.played.lock).toBe(1);

  // Push straight back out, and dash.
  await page.keyboard.down(KEY[back]);
  await page.keyboard.press('Space');
  const before = (await state(page)).sound.played.knock;
  const from = (await state(page)).tick;
  await waitSteps(page, 150);
  const spent = (await state(page)).tick - from;
  await page.keyboard.up(KEY[back]);
  expect((await runState(page)).roomId).toBe(there);
  const knocks = (await state(page)).sound.played.knock - before;
  expect(knocks).toBeGreaterThan(0);
  // Twice a second at the most, and one at once.
  expect(knocks).toBeLessThanOrEqual(Math.ceil((spent / 60) * 2) + 1);
  expect(errors).toEqual([]);
});

test('opens them again when the fight is won', async ({ page }) => {
  test.slow();
  const errors = await open(page, 'seed=7&debug=1&quality=low');
  await page.getByRole('checkbox', { name: 'invulnerable' }).check();
  await walkIn(page);
  await untilRun(page, 'the fight begins', (run) => run.phase === 'fighting');
  // Weaken everything, so that the gun ends the fight at once.
  await openContent(page, 'enemies.json');
  for (const box of await page.getByLabel(/^(husk|gnat|gatekeeper).*\.health$/).all()) {
    await box.fill('1');
  }
  await page.locator('#game').click();
  await page.keyboard.down('Space');
  await page.mouse.down();
  const box = (await page.locator('#game canvas').boundingBox())!;
  const swing = async (): Promise<string> => {
    const now = await state(page);
    const enemy = now.enemies.find((each) => each.active);
    if (enemy) {
      const { scrollX, scrollY, width, height } = now.camera;
      await page.mouse.move(
        box.x + (Math.min(width - 5, Math.max(5, enemy.x - scrollX)) * box.width) / width,
        box.y + (Math.min(height - 5, Math.max(5, enemy.y - scrollY)) * box.height) / height,
      );
    }
    return now.run!.phase;
  };
  await expect.poll(swing, { intervals: [100] }).toBe('cleared');
  await page.mouse.up();
  await page.keyboard.up('Space');
  expect((await runState(page)).doors.every((door) => !door.locked)).toBe(true);
  // The bars draw back, and then the slab sinks.
  await expect
    .poll(async () => (await doorsAre(page)).map(({ across, shut, lit }) => [across, shut, lit]))
    .toEqual((await runState(page)).doors.map(() => [0, 0, false]));
  expect(errors).toEqual([]);
});
