import { expect, test } from 'playwright/test';
import { open, openContent, state } from './game';
import { goTo, runState, untilRun, walkTo } from './run';

/** A run in the browser: doors, fights, the salvage bay, the lift, and its end (plan, Phase 3). */

test('walks through a door into a fight, whose doors lock as you come in and stay so until it is won', async ({
  page,
}) => {
  const errors = await open(page, 'seed=7&debug=1');
  const first = await runState(page);
  expect(first).toMatchObject({ seed: 7, sector: 0, kind: 'start', phase: 'quiet', ended: null });
  expect(first.doors.every((door) => !door.locked)).toBe(true);

  // Line up with the door, then go out by it.
  const { side, rect, to } = first.doors[0]!;
  const middle = { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
  const { player } = await state(page);
  const sideways = side === 'east' || side === 'west';
  await walkTo(page, sideways ? { x: player.x, y: middle.y } : { x: middle.x, y: player.y });
  await walkTo(page, middle, 8);
  const arrived = await untilRun(
    page,
    'in the next room',
    (run) => run.roomId === to && !run.moving,
  );
  // They lock as you come in, not when the fight begins.
  expect(arrived.doors.every((door) => door.locked)).toBe(true);

  await untilRun(page, 'the fight begins', (run) => run.phase === 'fighting');
  const fight = await state(page);
  expect(fight.run!.doors.every((door) => door.locked)).toBe(true);
  expect(fight.run!.wave).toMatchObject({ wave: 1 });
  await expect
    .poll(async () => (await state(page)).picture.fight.fixtures.doors.map(({ shut }) => shut))
    .toEqual(fight.run!.doors.map(() => 1));
  expect(errors).toEqual([]);
});

test('gives a plain fight a prize and a grade, and no other room', async ({ page }) => {
  const errors = await open(page, 'seed=7&debug=1');
  expect(await runState(page)).toMatchObject({ kind: 'start', prize: null, grade: null });
  const fight = await goTo(page, 0, 'fight');
  expect(['arms', 'frame', 'systems', 'repair', 'cache', 'scrap']).toContain(fight.prize);
  expect([1, 2, 3]).toContain(fight.grade);
  for (const kind of ['elite', 'bay', 'boss']) {
    expect(await goTo(page, 0, kind)).toMatchObject({ prize: null, grade: null });
  }
  expect(errors).toEqual([]);
});

test('offers three parts in the salvage bay, and lets you take one', async ({ page }) => {
  const errors = await open(page, 'seed=7&debug=1');
  await goTo(page, 0, 'bay');
  const { salvage } = await state(page);
  expect(salvage).toHaveLength(3);
  expect(new Set(salvage.map(({ partId }) => partId)).size).toBe(3);

  await page.locator('#game').click();
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await state(page)).picture.showing).toBe('bay');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await state(page)).tick).toBeGreaterThan(0);
  await expect
    .poll(async () => (await state(page)).salvage.filter(({ offer }) => offer).length)
    .toBe(0);
  const { build } = await state(page);
  expect(salvage.map(({ partId }) => partId)).toContain(
    Object.values(build).find((id) => salvage.some(({ partId }) => partId === id)),
  );
  expect(errors).toEqual([]);
});

test('rides the lift down once the boss is dead', async ({ page }) => {
  test.slow();
  const errors = await open(page, 'seed=7&debug=1');
  await page.getByRole('checkbox', { name: 'invulnerable' }).check();
  await goTo(page, 0, 'boss');
  const { boss } = await untilRun(page, 'the boss comes', (run) => run.boss !== null);
  expect(boss!.health).toBeGreaterThan(100);
  // Weaken everything, so that the gun ends the fight at once.
  await openContent(page, 'enemies.json');
  for (const box of await page.getByLabel(/^(husk|gnat|gatekeeper).*\.health$/).all()) {
    await box.fill('1');
  }
  await page.locator('#game').click();
  await page.keyboard.down('Space');
  await page.mouse.down();
  // Turn right round until nothing is left.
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

  const { lift } = await runState(page);
  expect(lift).not.toBeNull();
  await walkTo(page, lift!);
  await expect.poll(async () => (await runState(page)).action).toBe('ride');
  await page.keyboard.press('KeyE');
  await untilRun(page, 'in the next sector', (run) => run.sector === 1 && !run.moving);
  expect(await runState(page)).toMatchObject({ kind: 'start', phase: 'quiet' });
  expect(errors).toEqual([]);
});

test('ends when you go down, and starts again on the same seed or a new one', async ({ page }) => {
  test.slow();
  const errors = await open(page, 'seed=7&debug=1');
  // Fewer pips, so that it takes fewer hits.
  await openContent(page, 'parts.json');
  await page.getByLabel('fission-core.pips').fill('1');
  await goTo(page, 1, 'fight');
  await untilRun(page, 'the mech is lost', (run) => run.ended === 'lost', 60_000);
  const summary = page.getByRole('dialog', { name: 'The end of the run' });
  await expect(summary).toBeVisible();
  await expect(summary).toContainText('MECH LOST');
  await expect(summary).toContainText('Sector 2 of 3');

  await page.keyboard.press('KeyR');
  await expect(summary).toBeHidden();
  expect(await runState(page)).toMatchObject({ seed: 7, sector: 0, kind: 'start', ended: null });
  expect(new URL(page.url()).searchParams.get('seed')).toBe('7');
  expect(errors).toEqual([]);
});
