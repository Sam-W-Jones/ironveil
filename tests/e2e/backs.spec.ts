import { expect, test, type Page } from 'playwright/test';
import parts from '../../src/data/parts.json' with { type: 'json' };
import { hudRows, markX, pipSpan, rowY } from '../../src/game/hudLayout';
import { aimAt, fit, gapTo, oneHusk, poll, tapKey, theEnemy } from './foes';
import {
  freeze,
  hudColour,
  hudPixel,
  near,
  quietRoom,
  rgb,
  start,
  state,
  thickBars,
  tuning,
  unfreeze,
  viewToPage,
  waitSteps,
} from './game';

/** The back parts and their Q, through the real page (plan, Phase 4: parts). */

interface BackData {
  readonly dashCharges?: number;
  readonly fullDamage?: number;
  readonly radius?: number;
  readonly upMs?: number;
}
const backOf = (id: string): BackData => {
  const part = parts.find((each) => each.id === id);
  if (!part) throw new Error(`no ${id} part`);
  return part as unknown as BackData;
};

/** Presses and lets go of Q between two frames. */
const tapQ = (page: Page) => tapKey(page, 'KeyQ');

test('vector jets give a second dash, and the DASH bar is in two pieces', async ({ page }) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  await thickBars(page);
  const rows = hudRows(false);
  const middle = (): Promise<number[]> => hudColour(page, 'DASH', 0.5);
  const ready = rgb(tuning.hud.readyColor);

  // One dash, one piece: the middle of the bar is lit.
  const plain = (await state(page)).mech.dash;
  expect(plain.charges).toBe(1);
  await freeze(page);
  expect(near(await middle(), ready)).toBe(true);
  await unfreeze(page);

  await fit(page, { back: 'vector-jets' });
  const { mech, player } = await state(page);
  expect(mech.dash.charges).toBe(plain.charges + (backOf('vector-jets').dashCharges ?? 0));
  expect(mech.dash.charges).toBe(2);
  // Two pieces with a gap between, which is no longer lit; each piece is.
  await freeze(page);
  expect(near(await middle(), ready), 'the gap between the pieces').toBe(false);
  for (const i of [0, 1]) {
    const { x, width } = pipSpan(tuning, i, 2);
    const colour = await hudPixel(page, x + width / 2, rowY(tuning, rows, 'DASH'));
    expect(near(colour, ready), `piece ${i}`).toBe(true);
  }
  await unfreeze(page);

  // Dash toward the aim, three times, in steps the page counts. The first two
  // go, the third finds no charge, since the first has not come back yet.
  await aimAt(page, { x: player.x + 300, y: player.y });
  await poll(async () => Math.abs((await state(page)).player.aim)).toBeLessThan(0.01);
  const taps = await page.evaluate(async () => {
    const hook = () => {
      const now = window.ironveil?.state();
      if (!now) throw new Error('the game has not started');
      return now;
    };
    const tap = (): void => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
    };
    const until = (tick: number): Promise<void> =>
      new Promise((resolve) => {
        const look = (): void =>
          hook().tick >= tick ? resolve() : void requestAnimationFrame(look);
        look();
      });
    const start = hook().tick;
    const at: number[] = [hook().player.x];
    tap();
    await until(start + 16);
    at.push(hook().player.x);
    tap();
    await until(start + 32);
    at.push(hook().player.x);
    tap();
    await until(start + 44);
    at.push(hook().player.x);
    return { at, ticks: hook().tick - start };
  });
  const { distance, cooldownMs } = mech.dash;
  // The first charge is back after the cooldown, so the third press came before it.
  expect(taps.ticks).toBeLessThan((cooldownMs * 60) / 1000);
  expect(taps.at[1]! - taps.at[0]!).toBeCloseTo(distance, 3);
  expect(taps.at[2]! - taps.at[1]!).toBeCloseTo(distance, 3);
  expect(taps.at[3]).toBe(taps.at[2]);
  expect(errors).toEqual([]);
});

test('razor fins: Q sheds all the heat and cuts what is near, and does nothing when cool', async ({
  page,
}) => {
  test.slow();
  const errors = await start(page, '&debug=1');
  await thickBars(page);
  const fins = backOf('razor-fins');
  await fit(page, { back: 'razor-fins' });
  // A Husk that comes close and stays.
  await oneHusk(page, { range: 50 });
  await poll(async () => {
    const { enemy, now } = await theEnemy(page);
    return gapTo(now, enemy) < (fins.radius ?? 0) - 20;
  }).toBe(true);
  expect((await state(page)).ability).toMatchObject({ kind: 'vent', charge: 1, active: false });
  const full = (await theEnemy(page)).enemy.health;

  // With no heat to shed, Q does nothing and uses nothing up.
  await tapQ(page);
  const cool = await waitSteps(page, 10);
  expect(cool.ability?.charge).toBe(1);
  expect(cool.enemies[0]!.health).toBe(full);

  // Fire away from the Husk until the guns are hot, and press Q while they are.
  const husk = (await theEnemy(page)).enemy;
  const { player } = await state(page);
  await aimAt(page, { x: 2 * player.x - husk.x, y: 2 * player.y - husk.y });
  await page.mouse.down();
  await poll(async () => (await state(page)).weapon.heat).toBeGreaterThan(30);
  const before = await tapQ(page);
  const after = await waitSteps(page, 2);
  await page.mouse.up();
  // The guns went to the floor: only the shot or two since is left.
  expect(before.weapon.heat).toBeGreaterThan(30);
  expect(after.weapon.heat).toBeLessThan(10);
  // The Husk lost something, but never more than a full vent does.
  const lost = before.enemies[0]!.health - after.enemies[0]!.health;
  expect(lost).toBeGreaterThanOrEqual(1);
  expect(lost).toBeLessThanOrEqual(fins.fullDamage ?? 0);
  // It has to recharge: the bar is mostly empty, and a second press does nothing more.
  expect(after.ability?.charge).toBeLessThan(0.1);
  await freeze(page);
  expect(near(await hudColour(page, 'ABILITY', 0.5), rgb(tuning.hud.trackColor))).toBe(true);
  await unfreeze(page);
  const health = (await state(page)).enemies[0]!.health;
  await tapQ(page);
  expect((await waitSteps(page, 6)).enemies[0]!.health).toBe(health);
  expect(errors).toEqual([]);
});

test("the aegis' Q spares the next hit, and then falls", async ({ page }) => {
  // A thousand bullets land hits within a few seconds.
  const errors = await start(page, '&stress=1000&debug=1');
  await fit(page, { back: 'aegis-projector' });
  await thickBars(page);
  const toggle = page.getByRole('checkbox', { name: 'invulnerable' });
  await expect(toggle).toBeChecked();
  const { mech } = await state(page);
  expect(mech.backs.back.aegis?.upMs).toBe(backOf('aegis-projector').upMs);
  expect((await state(page)).ability).toMatchObject({ kind: 'aegis', charge: 1, active: false });

  // Q raises it, while nothing can hit; then it is the only thing between the mech and the bullets.
  await page.keyboard.press('KeyQ');
  await poll(async () => (await state(page)).ability?.active).toBe(true);
  await freeze(page);
  expect(near(await hudColour(page, 'ABILITY', 0.5), rgb(tuning.bullets.playerColor))).toBe(true);
  await unfreeze(page);
  const watch = await page.evaluateHandle(() => {
    const seen = {
      done: false,
      active: true,
      fell: [] as { pips: number; lastLost: string | null; tick: number }[],
    };
    const look = (): void => {
      const now = window.ironveil?.state();
      if (now) {
        const active = now.ability?.active ?? false;
        if (seen.active && !active) {
          seen.fell.push({ pips: now.player.pips, lastLost: now.player.lastLost, tick: now.tick });
        }
        seen.active = active;
      }
      if (!seen.done) requestAnimationFrame(look);
    };
    look();
    return seen;
  });
  await toggle.uncheck();

  // A hit takes it down, and the mech loses nothing.
  await poll(async () => (await state(page)).sound.played.aegisBreak).toBeGreaterThan(0);
  const seen = await watch.evaluate((each) => {
    each.done = true;
    return each;
  });
  expect(seen.fell).toHaveLength(1);
  expect(seen.fell[0]).toMatchObject({ pips: mech.armour.pips, lastLost: null });
  const down = await state(page);
  expect(down.ability?.active).toBe(false);
  expect(down.ability?.charge).toBeLessThan(0.2);
  // It was a hit that did it, and bullets still hit afterwards: the next one costs a pip.
  await poll(async () => (await state(page)).player.pips).toBeLessThan(mech.armour.pips);
  expect(errors).toEqual([]);
});

test('the ABILITY row names each back part, and has the colour of its bar', async ({ page }) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  await thickBars(page);

  /** The row's label as pixels, with the game held still. */
  const labelOf = async (): Promise<string> => {
    const rows = hudRows(true);
    const y = rowY(tuning, rows, 'ABILITY');
    const from = await viewToPage(page, tuning.hud.margin, y - tuning.hud.labelSize);
    const to = await viewToPage(page, markX(tuning, 0) - 4, y + tuning.hud.labelSize);
    const png = await page.screenshot({
      clip: { x: from.x, y: from.y, width: to.x - from.x, height: to.y - from.y },
    });
    return png.toString('base64');
  };

  // No back, and the jets, which have no Q: no row, and the ability is none.
  expect((await state(page)).ability).toBeNull();
  await fit(page, { back: 'vector-jets' });
  expect((await state(page)).ability).toBeNull();

  const labels = new Map<string, string>();
  const kinds = [
    ['pulse', 'pulse', tuning.pulse.color],
    ['razor-fins', 'vent', tuning.gear.ventColor],
    ['aegis-projector', 'aegis', tuning.bullets.playerColor],
    ['rush-pack', 'rush', tuning.bullets.playerColor],
  ] as const;
  for (const [back, kind, colour] of kinds) {
    await fit(page, { back });
    expect((await state(page)).ability).toMatchObject({ kind, charge: 1, active: false });
    await freeze(page);
    // Ready, the bar is lit in its own colour, along its whole length.
    for (const share of [0.1, 0.9]) {
      expect(
        near(await hudColour(page, 'ABILITY', share), rgb(colour)),
        `${kind} at ${share}`,
      ).toBe(true);
    }
    labels.set(kind, await labelOf());
    await unfreeze(page);
  }
  // Each kind writes its own word.
  expect(new Set(labels.values()).size).toBe(kinds.length);

  // A pulse that has been used shows its bar nearly empty, in the track colour.
  await fit(page, { back: 'pulse' });
  await page.keyboard.press('KeyQ');
  await poll(async () => (await state(page)).pulse?.fired).toBe(1);
  await freeze(page);
  expect(near(await hudColour(page, 'ABILITY', 0.5), rgb(tuning.hud.trackColor))).toBe(true);
  await unfreeze(page);
  expect(errors).toEqual([]);
});
