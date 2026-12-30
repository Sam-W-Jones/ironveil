import { expect, test, type Page } from 'playwright/test';
import { aimAt } from './foes';
import { open, sendKeys, state, waitSteps } from './game';
import { goTo, runState, walkTo } from './run';

/** Cover that breaks (plan, Phase 9), in the real game. */

/**
 * Gives the first start room, which the seed picks, one crate in place of its
 * own, a short way right of where you stand: the game reads its rooms from the
 * page's own script, so this changes the script on its way in. The rooms are
 * text that the page parses, once they pass a size.
 */
async function withCrateBesideStart(page: Page): Promise<void> {
  await page.route('**/assets/index-*.js', async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    const patched = body.replace(
      /("id":"four-blocks","kinds":\["start"\],[^[]*"cover":\[[^\]]*\],)"crates":\[[^\]]*\],"playerStart":\{"x":(\d+),"y":(\d+)\}/,
      (_all, head: string, x: string, y: string) =>
        `${head}"crates":[{"x":${Number(x) + 120},"y":${Number(y) - 24},"w":48,"h":48}],"playerStart":{"x":${x},"y":${y}}`,
    );
    if (patched === body) throw new Error('the start room is not where the test looks for it');
    await route.fulfill({ response, body: patched });
  });
}

const crateOf = async (page: Page) => (await state(page)).crates;

test('a crate breaks under fire, can be walked through, and stays broken when you come back', async ({
  page,
}) => {
  test.slow();
  await withCrateBesideStart(page);
  const errors = await open(page, 'seed=7&debug=1');
  // Fewer shots than the shipped health, so a slow machine is not kept waiting.
  await page.getByLabel('crates.health').fill('15');
  const first = await state(page);
  expect(first.run).toMatchObject({ kind: 'start' });
  const [crate] = first.crates;
  if (!crate) throw new Error('the room has no crate: the page was not changed as the test meant');
  expect(crate).toMatchObject({ damage: 0, broken: false });
  const middle = { x: crate.x + crate.w / 2, y: crate.y + crate.h / 2 };
  expect(first.cover.some(({ x, y }) => x === crate.x && y === crate.y)).toBe(true);
  // It is where the mech's shots go, level with it.
  expect(Math.abs(first.player.y - middle.y)).toBeLessThan(crate.h / 2);

  // It stops the mech as cover does.
  const near = { x: crate.x - 20, y: middle.y };
  await walkTo(page, near, 12);
  await sendKeys(page, 'keydown', ['KeyD']);
  await waitSteps(page, 40);
  await sendKeys(page, 'keyup', ['KeyD']);
  expect((await state(page)).player.x).toBeLessThan(crate.x);

  // Shoot it until it breaks. Its damage only goes up, and the shot's end is where it was.
  await aimAt(page, middle);
  await page.mouse.down();
  let seen = 0;
  await expect
    .poll(
      async () => {
        const now = (await crateOf(page))[0];
        if (!now) return 'gone';
        expect(now.damage).toBeGreaterThanOrEqual(seen);
        seen = now.damage;
        return now.broken ? 'broken' : 'standing';
      },
      { timeout: 120_000 },
    )
    .toBe('broken');
  await page.mouse.up();
  expect(seen).toBeGreaterThan(0);
  await waitSteps(page, 3);
  expect((await state(page)).cover.some(({ x, y }) => x === crate.x && y === crate.y)).toBe(false);

  // Walk through where it stood.
  await walkTo(page, { x: middle.x + crate.w, y: middle.y }, 12);
  expect((await state(page)).player.x).toBeGreaterThan(crate.x + crate.w);

  // Leave, and come back: it is open still.
  await goTo(page, 0, 'bay');
  expect((await crateOf(page)).every((each) => each.x !== crate.x || each.y !== crate.y)).toBe(
    true,
  );
  await page.getByLabel('Go to room').selectOption('0 start');
  await expect.poll(async () => (await runState(page)).kind).toBe('start');
  const back = await state(page);
  expect(back.crates.filter(({ x, y }) => x === crate.x && y === crate.y)).toEqual([]);
  expect(back.cover.some(({ x, y }) => x === crate.x && y === crate.y)).toBe(false);
  await walkTo(page, { x: middle.x, y: middle.y }, 12);
  expect(Math.abs((await state(page)).player.x - middle.x)).toBeLessThan(14);
  expect(errors).toEqual([]);
});
