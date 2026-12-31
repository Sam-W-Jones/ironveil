import { expect, test } from 'playwright/test';
import parts from '../../src/data/parts.json' with { type: 'json' };
import { fit, poll, tapKey } from './foes';
import { fightOf, freeze, quietRoom, start, state, tuning, unfreeze, waitSteps } from './game';

/** Legs that are not a pair (plan, Phases 4 and 11), through the real page. */

const quad = parts.find((part) => part.id === 'quad-legs') as
  | { steady?: boolean; dash: { distance: number; invulnMs: number; durationMs: number } }
  | undefined;
if (!quad?.steady) throw new Error('the quad legs are not steady');

test('quad legs are steady under any weight, and their dash shields only its start', async ({
  page,
}) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  await page.getByRole('checkbox', { name: 'invulnerable' }).uncheck();
  // Heavy arms, so that the weight is over what any of the middling legs carry.
  await fit(page, { legs: 'quad-legs', leftArm: 'siege-mortar', rightArm: 'rotary-cannon' });
  const steady = (await state(page)).mech;
  expect(steady.budget.weight).toBeGreaterThan(steady.budget.carry);
  expect(steady.speedShare).toBe(1);
  // The plan gave them 100 ms of a 200 ms dash, where it was none.
  expect(steady.dash.invulnMs).toBe(quad.dash.invulnMs);
  expect(steady.dash.invulnMs).toBeGreaterThan(0);
  expect(steady.dash.invulnMs).toBeLessThan(quad.dash.durationMs);
  expect(steady.dash.distance).toBe(quad.dash.distance);

  // The same load on ordinary legs slows the walk and the dash, as the tuning says.
  await fit(page, { legs: 'biped-legs' });
  const plain = (await state(page)).mech;
  const over = plain.budget.weight - plain.budget.carry;
  expect(over).toBeGreaterThan(0);
  expect(plain.speedShare).toBeCloseTo(
    Math.max(tuning.weight.minSpeedShare, 1 - tuning.weight.slowPerUnit * over),
    9,
  );
  expect(plain.speedShare).toBeLessThan(1);
  expect(plain.dash.invulnMs).toBeGreaterThan(0);

  // In a dash, ordinary legs cannot be hit all the way, and the quad legs only at first.
  const dashes = async (): Promise<{ frames: number; shielded: number }> => {
    const watch = await page.evaluateHandle(() => {
      const seen = { done: false, frames: 0, shielded: 0 };
      const look = (): void => {
        const now = window.ironveil?.state();
        if (now?.player.dashing) {
          seen.frames += 1;
          if (now.player.invulnerable) seen.shielded += 1;
        }
        if (!seen.done) requestAnimationFrame(look);
      };
      look();
      return seen;
    });
    await tapKey(page, 'Space');
    await poll(async () => (await state(page)).player.dashCharge).toBeLessThan(1);
    await waitSteps(page, 30);
    return watch.evaluate((seen) => {
      seen.done = true;
      return { frames: seen.frames, shielded: seen.shielded };
    });
  };
  const ordinary = await dashes();
  expect(ordinary.frames).toBeGreaterThan(0);
  expect(ordinary.shielded).toBeGreaterThan(0);
  await poll(async () => (await state(page)).player.dashCharge).toBe(1);
  await fit(page, { legs: 'quad-legs' });
  const heavy = await dashes();
  expect(heavy.frames).toBeGreaterThan(0);
  // Software drawing may catch one frame only, so only that it cannot be more than the dash.
  expect(heavy.shielded).toBeLessThanOrEqual(heavy.frames);
  expect(errors).toEqual([]);
});

test('quad legs are drawn with more triangles than two legs, and go dark when offline', async ({
  page,
}) => {
  // A thousand bullets land hits within a few seconds.
  const errors = await start(page, '&stress=1000&debug=1');
  // Only a core and legs, so that the first part a hit takes is the legs.
  await fit(page, { leftArm: '', rightArm: '' });
  await fit(page, { legs: 'biped-legs' });
  await freeze(page);
  const two = await state(page);
  await unfreeze(page);
  await fit(page, { legs: 'quad-legs' });
  await freeze(page);
  const four = await state(page);
  await unfreeze(page);
  expect(four.build.legs).toBe('quad-legs');
  // The stage's report does not say which legs it draws, so the cost of the
  // picture stands in: the same mech with four legs is drawn with more.
  expect(four.picture.triangles).toBeGreaterThan(two.picture.triangles);
  expect(four.picture.fight.mech.dark).toEqual([]);

  const toggle = page.getByRole('checkbox', { name: 'invulnerable' });
  await toggle.uncheck();
  await poll(async () => (await state(page)).player.offline).toEqual(['legs']);
  await toggle.check();
  await poll(async () => (await fightOf(page)).mech.dark).toEqual(['legs']);
  expect((await state(page)).player.down).toBe(false);

  // Repaired, they come back.
  await page.getByRole('button', { name: 'Repair all' }).click();
  await poll(async () => (await fightOf(page)).mech.dark).toEqual([]);
  expect(errors).toEqual([]);
});

test('six legs and tracks carry their mech, and go dark when offline', async ({ page }) => {
  const errors = await start(page, '&stress=1000&debug=1');
  await fit(page, { leftArm: '', rightArm: '' });
  const toggle = page.getByRole('checkbox', { name: 'invulnerable' });
  for (const legs of ['siege-legs', 'crawler-legs']) {
    await fit(page, { legs });
    const { mech, picture } = await state(page);
    expect(mech.speedShare, legs).toBe(1);
    expect(picture.fight.mech.visible, legs).toBe(true);
    await toggle.uncheck();
    await poll(async () => (await state(page)).player.offline).toEqual(['legs']);
    await toggle.check();
    await poll(async () => (await fightOf(page)).mech.dark).toEqual(['legs']);
    // It still goes, on what is left of them.
    const { x } = (await state(page)).player;
    await page.keyboard.down('KeyD');
    await poll(async () => (await state(page)).player.x).toBeGreaterThan(x + 20);
    await page.keyboard.up('KeyD');
    await page.getByRole('button', { name: 'Repair all' }).click();
    await poll(async () => (await fightOf(page)).mech.dark).toEqual([]);
  }
  expect(errors).toEqual([]);
});
