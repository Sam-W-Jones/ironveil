import { expect, test, type Page } from 'playwright/test';
import upgrades from '../../src/data/upgrades/legs.json' with { type: 'json' };
import { fit, poll } from './foes';
import { quietRoom, start, state, waitSteps } from './game';
import { hold, PAD, plugIn } from './menus';

/** The hover legs' Skate (plan, Phase 12): a dash that goes on for as long as it is held, and is paid for in heat. */

const skate = upgrades.find(({ id }) => id === 'skate')?.set.dash as
  { skate?: { heatPerSecond: number; speedShare: number } } | undefined;
if (!skate?.skate) throw new Error('legs.json no longer has the Skate upgrade');
const { heatPerSecond, speedShare } = skate.skate;

/** The two ways to hold dash. */
const HOLDS: Readonly<Record<string, (page: Page, on: boolean) => Promise<unknown>>> = {
  'the key': (page, on) => (on ? page.keyboard.down('Space') : page.keyboard.up('Space')),
  'a controller': (page, on) => hold(page, PAD.a, on),
};

/** One look at the mech, in a frame. */
interface Look {
  readonly tick: number;
  readonly heat: number;
  readonly locked: boolean;
  readonly dashing: boolean;
  /** How far the last step took it, in pixels. */
  readonly moved: number;
}

/** Looks at the mech in every frame until it is stopped: a poll would miss most of a skate. */
async function watch(page: Page): Promise<() => Promise<Look[]>> {
  const seen = await page.evaluateHandle(() => {
    const seen = { done: false, looks: [] as Look[] };
    const look = (): void => {
      const now = window.ironveil?.state();
      if (now && now.tick !== seen.looks.at(-1)?.tick) {
        const { x, y, prevX, prevY, dashing } = now.player;
        const { heat, overheated: locked } = now.weapon;
        const moved = Math.hypot(x - prevX, y - prevY);
        seen.looks.push({ tick: now.tick, heat, locked, dashing, moved });
      }
      if (!seen.done) requestAnimationFrame(look);
    };
    look();
    return seen;
  });
  return () =>
    seen.evaluate((seen) => {
      seen.done = true;
      return seen.looks;
    });
}

/** A quiet room and a mech on these legs with no arms, so that only a skate makes heat. */
async function onLegs(page: Page, legs: string): Promise<string[]> {
  await plugIn(page);
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  await fit(page, { legs, leftArm: '', rightArm: '' });
  await poll(async () => (await state(page)).player.dashCharge).toBe(1);
  return errors;
}

for (const [by, holdDash] of Object.entries(HOLDS)) {
  test(`a skate goes on while dash is held with ${by}, and ends when it is let go`, async ({
    page,
  }) => {
    const errors = await onLegs(page, 'hover-legs^skate');
    const { mech, weapon } = await state(page);
    const cold = weapon.heat;
    const stop = await watch(page);
    await holdDash(page, true);
    await poll(async () => (await state(page)).weapon.heat).toBeGreaterThan(cold + 12);
    await holdDash(page, false);
    // Time for the heat to start to fall, once nothing adds to it.
    const pause = Math.ceil((mech.heat.coolDelayMs * 60) / 1000);
    await waitSteps(page, pause + 30);
    const looks = await stop();

    // Past the dash's own end it goes on, faster than it walks, and every step of it is paid for.
    const skating = looks.filter(({ dashing, heat }) => !dashing && heat > cold + 2);
    const rising = skating.filter(({ heat }, i) => i === 0 || heat > skating[i - 1]!.heat);
    expect(rising.length).toBeGreaterThan(1);
    const walk = mech.player.moveSpeed / 60;
    const pace = ((mech.dash.distance / mech.dash.durationMs) * 1000 * speedShare) / 60;
    expect(pace).toBeGreaterThan(walk);
    expect(Math.max(...rising.map(({ moved }) => moved))).toBeCloseTo(pace, 1);
    const [first, last] = [rising[0]!, rising.at(-1)!];
    const each = (last.heat - first.heat) / (last.tick - first.tick);
    expect(each).toBeCloseTo(heatPerSecond / 60, 1);
    // Let go, it glides to a stop and cools, and the arms were never locked.
    expect((await state(page)).weapon.heat).toBeLessThan(last.heat);
    expect(looks.at(-1)!.moved).toBeLessThan(walk);
    expect(looks.some(({ locked }) => locked)).toBe(false);
    expect(errors).toEqual([]);
  });
}

test('a skate ends when the heat runs out, though dash is still held', async ({ page }) => {
  const errors = await onLegs(page, 'hover-legs^skate');
  const { mech } = await state(page);
  const stop = await watch(page);
  await page.keyboard.down('Space');
  await poll(async () => (await state(page)).weapon.overheated).toBe(true);
  // The lockout runs its course under the held key, and no new skate begins.
  await poll(async () => (await state(page)).weapon.overheated).toBe(false);
  await waitSteps(page, 20);
  const looks = await stop();
  const end = looks.findIndex(({ locked }) => locked);
  expect(looks[end]!.heat).toBeGreaterThan(mech.heat.capacity * 0.9);
  const after = looks.slice(end).map(({ heat }) => heat);
  expect(after.every((heat, i) => i === 0 || heat <= after[i - 1]!)).toBe(true);
  expect(looks.at(-1)!.moved).toBeLessThan(mech.player.moveSpeed / 60);
  await page.keyboard.up('Space');
  expect(errors).toEqual([]);
});

test('the plain hover legs dash once, however long dash is held', async ({ page }) => {
  const errors = await onLegs(page, 'hover-legs');
  const { weapon, mech } = await state(page);
  const stop = await watch(page);
  await page.keyboard.down('Space');
  await poll(async () => (await state(page)).player.dashCharge).toBeLessThan(1);
  await waitSteps(page, Math.ceil((mech.dash.durationMs * 60) / 1000) + 40);
  const looks = await stop();
  expect(looks.at(-1)!.moved).toBeLessThan(mech.player.moveSpeed / 60);
  expect(Math.max(...looks.map(({ heat }) => heat))).toBeLessThanOrEqual(weapon.heat + 1e-6);
  await page.keyboard.up('Space');
  expect(errors).toEqual([]);
});
