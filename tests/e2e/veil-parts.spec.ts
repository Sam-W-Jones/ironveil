import { expect, test } from 'playwright/test';
import room from '../../src/data/room.json' with { type: 'json' };
import { aimAt, fit, poll, tapKey } from './foes';
import { quietRoom, start, state, waitSteps } from './game';
import { walkTo } from './run';
import { dataOf, record } from './veil';

/** The Veil-touched parts' own rules (plan, Phase 5), through the real page. */

/** The cover block that lies straight above the mech's start. */
const block = room.cover.find(
  (each) => each.x <= room.playerStart.x && room.playerStart.x <= each.x + each.w,
)!;
const bottom = block.y + block.h;

/** Holds the trigger down for a moment, which is one volley of any arm that fires at most 8 times a second. */
const click = async (page: import('playwright/test').Page): Promise<void> => {
  await page.mouse.down();
  await page.mouse.up();
};

test('a null core never locks the guns: heat past the limit costs a pip instead', async ({
  page,
}) => {
  test.slow();
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  await page.getByRole('checkbox', { name: 'invulnerable' }).uncheck();
  const { player } = await state(page);
  await aimAt(page, { x: player.x, y: player.y - 300 });

  // The plain core locks the guns at the limit, and keeps its armour.
  const plain = await record(page);
  await page.mouse.down();
  await poll(async () => (await state(page)).weapon.overheated).toBe(true);
  await page.mouse.up();
  const locked = await plain.stop();
  expect(locked.every((frame) => frame.pips === (locked[0]?.pips ?? -1))).toBe(true);
  await poll(async () => (await state(page)).weapon.overheated).toBe(false);
  await poll(async () => (await state(page)).weapon.heat).toBeLessThan(1);

  await fit(page, { core: 'null-core' });
  const full = (await state(page)).mech.armour.pips;
  expect(full).toBe(dataOf<{ pips: number }>('null-core').pips);
  const watch = await record(page);
  await page.mouse.down();
  await poll(async () => (await state(page)).player.pips).toBeLessThan(full);
  // On past the burn, so that a gun that had locked would show it.
  await waitSteps(page, 40);
  await page.mouse.up();
  const frames = await watch.stop();

  const { heatCapacity } = dataOf<{ heatCapacity: number }>('null-core');
  expect(frames.some((frame) => frame.overheated)).toBe(false);
  expect(Math.max(...frames.map((frame) => frame.heat))).toBeLessThanOrEqual(heatCapacity);
  const burn = frames.findIndex((frame) => frame.pips < full);
  expect(frames[burn]!.pips).toBe(full - 1);
  expect(frames[burn]!.lastLost, 'a pip, not a part').toBeNull();
  // It went on firing after the burn.
  expect(frames.slice(burn + 10).some((frame) => frame.mine.length > 0)).toBe(true);
  expect(errors).toEqual([]);
});

test('slip legs dash through cover and end clear of it; biped legs stop at it', async ({
  page,
}) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  const slip = dataOf<{ dash: { distance: number } }>('slip-legs').dash.distance;
  const radius = (await state(page)).mech.player.bodyRadius;
  // So far below the block that a slip's full length would end in its upper part.
  const y0 = block.y + block.h / 4 + slip;
  const x0 = block.x + block.w / 2;

  const dash = async (): Promise<{ x: number; y: number }> => {
    await walkTo(page, { x: x0, y: y0 }, 8);
    await waitSteps(page, 20);
    const { player } = await state(page);
    await aimAt(page, { x: player.x, y: player.y - 300 });
    await poll(async () => (await state(page)).player.dashCharge).toBe(1);
    await tapKey(page, 'Space');
    await poll(async () => (await state(page)).player.dashing).toBe(true);
    await poll(async () => (await state(page)).player.dashing).toBe(false);
    const after = await state(page);
    expect(Math.abs(after.player.x - player.x), 'it went straight up').toBeLessThan(6);
    return after.player;
  };

  const biped = await dash();
  // Stopped by the block's face, short of the nominal end.
  expect(biped.y).toBeGreaterThanOrEqual(bottom + radius - 1);

  await fit(page, { legs: 'slip-legs' });
  const through = await dash();
  const inside = through.y > block.y - radius + 1 && through.y < bottom + radius - 1;
  expect(inside, `ended at ${through.y}, inside the block`).toBe(false);
  // It crossed the block: it is on the far side.
  expect(through.y).toBeLessThanOrEqual(block.y - radius + 1);
  expect(errors).toEqual([]);
});

test('the echo carbine fires each volley again from where it was fired', async ({ page }) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  await fit(page, { leftArm: 'echo-carbine' });
  const gun = dataOf<{ echoMs: number; heatPerShot: number }>('echo-carbine');
  const { player } = await state(page);
  await aimAt(page, { x: player.x, y: player.y - 300 });
  await poll(async () => (await state(page)).bullets.player).toBe(0);

  const watch = await record(page);
  await click(page);
  // Walking off sideways, so that the mech is somewhere else when the echo comes.
  await page.keyboard.down('KeyA');
  await waitSteps(page, Math.ceil((gun.echoMs * 60) / 1000) + 15);
  await page.keyboard.up('KeyA');
  const frames = await watch.stop();

  const first = frames.find((frame) => frame.mine.length > 0)!;
  const shot = first.mine[0]!;
  const muzzle = { x: shot.prevX, y: shot.prevY };
  const way = { x: shot.x - shot.prevX, y: shot.y - shot.prevY };
  const length = Math.hypot(way.x, way.y);
  expect(
    frames.some((frame) => frame.echoes === 1),
    'an echo waited',
  ).toBe(true);
  const due = frames.find((frame) => frame.tick > first.tick && frame.echoes === 0)!;
  // The mech has moved off, and a bullet is at the muzzle again, long after the first left it.
  expect(Math.abs(due.x - muzzle.x)).toBeGreaterThan(50);
  const again = frames.filter(
    (frame) =>
      frame.tick >= due.tick &&
      frame.mine.some((b) => Math.hypot(b.x - muzzle.x, b.y - muzzle.y) < 40),
  );
  expect(again.length, 'a second volley left the muzzle').toBeGreaterThan(0);
  // Both flew the same line, whatever the mech did meanwhile.
  for (const frame of frames) {
    for (const b of frame.mine) {
      const across = Math.abs((b.x - muzzle.x) * way.y - (b.y - muzzle.y) * way.x) / length;
      expect(across).toBeLessThan(2);
    }
  }
  // An echo costs no heat.
  const { floor } = (await state(page)).mech.heat;
  expect(Math.max(...frames.map((frame) => frame.heat))).toBeLessThanOrEqual(
    floor + gun.heatPerShot + 1e-6,
  );
  expect(errors).toEqual([]);
});

test('a hollow lance shot passes cover that an autocannon shot stops at', async ({ page }) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  const { player } = await state(page);
  expect(player.x).toBeGreaterThan(block.x);
  expect(player.x).toBeLessThan(block.x + block.w);
  await aimAt(page, { x: player.x, y: 40 });

  /** The highest point on the page any of one volley's bullets reaches: the least y. */
  const farthest = async (): Promise<number> => {
    await poll(async () => (await state(page)).bullets.player).toBe(0);
    const watch = await record(page);
    await click(page);
    await waitSteps(page, 50);
    const frames = await watch.stop();
    return Math.min(...frames.flatMap((frame) => frame.mine.map((b) => b.y)));
  };
  expect(await farthest(), 'the autocannon').toBeGreaterThanOrEqual(bottom - 1);
  await fit(page, { leftArm: 'hollow-lance' });
  expect(await farthest(), 'the lance').toBeLessThan(block.y);
  expect(errors).toEqual([]);
});
