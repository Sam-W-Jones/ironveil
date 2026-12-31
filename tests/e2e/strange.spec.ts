import { expect, test } from 'playwright/test';
import parts from '../../src/data/parts.json' with { type: 'json' };
import type { SlotName } from '../../src/sim/build';
import { aimAt, fit, tapKey } from './foes';
import { quietRoom, start, state, waitSteps } from './game';

/** The strange parts of Phase 12, through the real page: that each is drawn and played there. What each does is tested without one. */

/** Each of them, and the slot it is tried in. */
const STRANGE = parts
  .filter((part) => 'strange' in part && part.strange)
  .map(({ id, slot }) => ({ id, at: slot === 'arm' ? 'leftArm' : (slot as SlotName) }));

test('every strange part can be worn, fired, dashed with and used, and nothing goes wrong', async ({
  page,
}) => {
  test.slow();
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  const { build } = await state(page);
  expect(STRANGE).toHaveLength(14);
  for (const { id, at } of STRANGE) {
    await fit(page, { [at]: id });
    const { player } = await state(page);
    await aimAt(page, { x: player.x + 200, y: player.y - 100 });
    await page.mouse.down();
    await waitSteps(page, 10);
    await tapKey(page, 'Space');
    await tapKey(page, 'KeyQ');
    await waitSteps(page, 20);
    await page.mouse.up();
    await waitSteps(page, 10);
    const after = await state(page);
    expect(after.picture.fight.mech.visible, id).toBe(true);
    expect(errors, id).toEqual([]);
    await fit(page, { [at]: build[at] ?? '' });
  }
});

test('an open frame fires four guns on one trigger, and is drawn with them', async ({ page }) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  await fit(page, { core: 'open-frame' });
  await fit(page, { rightArm: 'autocannon', head: 'autocannon', back: 'autocannon' });
  const { player } = await state(page);
  await aimAt(page, { x: player.x + 200, y: player.y });
  await page.mouse.down();
  await waitSteps(page, 6);
  const { mech, bullets } = await state(page);
  await page.mouse.up();
  expect(Object.values(mech.guns).filter((gun) => gun !== null)).toHaveLength(4);
  expect(bullets.player).toBeGreaterThanOrEqual(4);
  expect(errors).toEqual([]);
});
