import { expect, test } from 'playwright/test';
import enemies from '../../src/data/enemies.json' with { type: 'json' };
import type { EnemyState, TestState } from '../../src/game/testHook';
import { warningRadius } from '../../src/stage/effects';
import { freeze, quietRoom, start, state, toPage, tuning, unfreeze } from './game';

const poll = <T>(read: () => Promise<T>) => expect.poll(read, { intervals: [50] });

/** What the stage shows of the enemy at index `i` in the state, which it lists in the same order. */
const shownOf = ({ picture }: TestState, i: number) => picture.fight.enemies[i];

/** Whether all of an enemy is inside the view. */
function inView(enemy: EnemyState, { camera }: TestState): boolean {
  const left = enemy.x - enemy.radius - camera.scrollX;
  const top = enemy.y - enemy.radius - camera.scrollY;
  return (
    left > 0 &&
    top > 0 &&
    left + 2 * enemy.radius < camera.width &&
    top + 2 * enemy.radius < camera.height
  );
}

test('Husks arrive together away from you, warn and flash while they warm up, then close in', async ({
  page,
}) => {
  const errors = await start(page, '&debug=1');
  await page.getByRole('checkbox', { name: 'invulnerable' }).check();
  // The pointer is over the panel, so stop the view leaning toward it.
  await page.getByLabel('camera.lean', { exact: true }).fill('0');
  // A long warmup, so the checks below finish inside it on a slow machine.
  await page.getByLabel('enemies.warmupMs').fill('3000');
  // A wide warning ring, so a pixel check cannot miss it.
  await page.getByLabel('husk.warningWidth').fill('6');
  await poll(async () => (await state(page)).enemies.length).toBe(tuning.enemies.count);
  const arrived = await state(page);
  for (const enemy of arrived.enemies) {
    expect(enemy.active).toBe(false);
    const away = Math.hypot(enemy.x - arrived.player.x, enemy.y - arrived.player.y);
    expect(away).toBeGreaterThanOrEqual(tuning.enemies.spawnDistance);
  }

  // Any one will do: the stage shows them all, in view or not. Seed 1
  // always puts them in the same places.
  const index = 0;
  const husk = arrived.enemies[index]!;

  // The spawn warning: a ring that closes onto it as it warms up, from the
  // size the tuning gives down to its edge, and the stage shows the very
  // size the age asks for.
  await freeze(page);
  const warming = await state(page);
  const young = warming.enemies[index]!;
  expect(young.active).toBe(false);
  const { warningScale } = tuning.husk;
  const ring = warningRadius(young.age, 3000, young.radius, warningScale);
  expect(ring).toBeGreaterThan(young.radius + 6);
  const shown = shownOf(warming, index);
  expect(shown?.ring).toBeCloseTo(ring, 6);
  expect([shown?.x, shown?.y]).toEqual([young.x, young.y]);
  await unfreeze(page);

  // It closes onto the edge, and only ever closes.
  const rings: number[] = [];
  await poll(async () => {
    const now = await state(page);
    const seen = shownOf(now, index)?.ring ?? null;
    if (seen !== null && seen !== rings.at(-1)) rings.push(seen);
    return seen === null && now.enemies[index]!.active;
  }).toBe(true);
  expect(rings.length).toBeGreaterThan(2);
  expect(rings).toEqual([...rings].sort((a, b) => b - a));
  expect(Math.min(...rings)).toBeGreaterThanOrEqual(husk.radius);

  // Once warm, it walks toward you.
  const distance = (s: TestState) => {
    const enemy = s.enemies[index]!;
    return Math.hypot(enemy.x - s.player.x, enemy.y - s.player.y);
  };
  await poll(async () => distance(await state(page))).toBeLessThan(distance(arrived) - 20);
  expect(errors).toEqual([]);
});

test('the spawn button adds one at once, and your bullets flash it and wear it down until it bursts', async ({
  page,
}) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  await page.getByRole('checkbox', { name: 'invulnerable' }).check();
  // Close, so no cover comes between you.
  await page.getByText('enemies.json', { exact: true }).click();
  await page.getByLabel('husk.move.range').fill('120');
  // A long hit flash and a slow burst, so the checks land inside them on a
  // slow machine. A hit soon after another starts no flash of its own, so the
  // one there is may be a while old.
  await page.getByLabel('husk.hitFlashMs').fill('1500');
  await expect(page.getByLabel('husk.hitFlashMs')).toHaveValue('1500');
  await page.getByLabel('husk.deathMs').fill('2000');
  await page.getByRole('button', { name: 'Spawn enemy' }).click();
  await poll(async () => (await state(page)).enemies.length).toBe(1);
  await expect(page.locator('#debug-panel .status')).toContainText('enemies 1');
  await poll(async () => (await state(page)).enemies[0]?.active).toBe(true);

  // Once it is in view, hold the trigger, keeping the aim on it as it comes,
  // until `done` says its health is low enough; then let go. Freezing the
  // game lets go of the trigger too, as losing focus does.
  const full = (await state(page)).enemies[0]!.health;
  let lastSeen = { x: 0, y: 0, tick: 0 };
  const fireUntil = async (done: (health: number) => boolean) => {
    let pressed = false;
    await poll(async () => {
      const now = await state(page);
      const [husk] = now.enemies;
      const health = husk?.health ?? 0;
      if (husk) lastSeen = { x: husk.x, y: husk.y, tick: now.tick };
      if (husk && !done(health) && inView(husk, now)) {
        const aim = await toPage(page, husk.x, husk.y);
        await page.mouse.move(aim.x, aim.y);
        if (!pressed) await page.mouse.down();
        pressed = true;
      }
      return done(health);
    }).toBe(true);
    await page.mouse.up();
  };

  // Hit and still alive, the stage covers it in the hit colour, which fades.
  await fireUntil((health) => health < full - 1);
  await freeze(page);
  const hurt = await state(page);
  if (!hurt.enemies[0]) throw new Error('the Husk died too soon');
  expect(hurt.picture.fight.enemies).toHaveLength(1);
  expect(hurt.picture.fight.enemies[0]!.flash).toBeGreaterThan(0.2);
  expect(hurt.picture.fight.enemies[0]!.flash).toBeLessThanOrEqual(0.8);
  await unfreeze(page);

  // Killed, it is gone from the room and from the stage, and a burst begins
  // where it died, which is over when its time is up.
  await fireUntil((health) => health <= 0);
  await freeze(page);
  const after = await state(page);
  expect(after.enemies).toEqual([]);
  expect(after.picture.fight.enemies).toEqual([]);
  const burst = after.bursts.at(-1);
  if (!burst) throw new Error('no burst');
  expect(burst.radius).toBe(hurt.enemies[0].radius);
  // It may have walked on between the last look and its death, for as long as there were steps.
  const walked =
    (enemies.find(({ id }) => id === 'husk')!.moveSpeed * (after.tick - lastSeen.tick)) / 60;
  expect(Math.hypot(burst.x - lastSeen.x, burst.y - lastSeen.y)).toBeLessThanOrEqual(walked + 1);
  // The clicks above started the sound, so each hit and the kill were heard.
  expect(after.sound.played.hit).toBeGreaterThan(0);
  expect(after.sound.played.kill).toBe(1);
  await unfreeze(page);
  await poll(async () => (await state(page)).bursts).toEqual([]);
  await expect(page.locator('#debug-panel .status')).toContainText('enemies 0');
  expect(errors).toEqual([]);
});
