import { expect, test } from 'playwright/test';
import type { BulletState } from '../../src/game/testHook';
import { colourAt, freeze, near, rgb, start, state, toPage, tuning, waitSteps } from './game';

test('?stress=N keeps N enemy bullets flying, and the panel counts them', async ({ page }) => {
  const errors = await start(page, '&stress=200&debug=1');
  const first = await waitSteps(page, 5);
  expect(first.bullets).toMatchObject({ enemy: 200, player: 0, stress: 200 });
  expect(first.player.invulnerable).toBe(true);

  const later = await waitSteps(page, 60);
  expect(later.bullets.enemy).toBe(200);
  expect(later.bullets.firstEnemy[0]).not.toEqual(first.bullets.firstEnemy[0]);

  const status = page.locator('#debug-panel .status');
  await expect(status).toContainText('bullets 200 · enemy 200 · yours 0');
  await expect(status).toContainText('stress 200');
  await expect(status).toContainText('you cannot be hit');
  await expect(page.getByRole('checkbox', { name: 'invulnerable' })).toBeChecked();
  expect(errors).toEqual([]);
});

test('enemy bullets are hot pink, with a glow that fades into the floor', async ({ page }) => {
  const errors = await start(page, '&stress=30');
  await waitSteps(page, 2);
  // In the background the game stops stepping, so the bullets hold still on
  // screen, exactly where the state below says they were drawn last.
  await freeze(page);
  const { bullets, player, camera } = await state(page);

  // Drawing puts a bullet somewhere between its last two positions; the
  // middle is never further from it than half a step, well inside the core.
  const middle = (b: BulletState) => ({ x: (b.prevX + b.x) / 2, y: (b.prevY + b.y) / 2 });
  const glow = tuning.stress.radius * tuning.bullets.enemyGlowSize;
  const margin = 2 * glow + 8;
  const lone = bullets.firstEnemy.find((bullet) => {
    const at = middle(bullet);
    const inView =
      at.x - camera.scrollX > margin &&
      at.x - camera.scrollX < camera.width - margin &&
      at.y - camera.scrollY > margin &&
      at.y - camera.scrollY < camera.height - margin;
    // The mech stands tall on the stage, so keep well clear of it.
    const clearOfMech = Math.hypot(at.x - player.x, at.y - player.y) > 96 + margin;
    const clearOfBullets = bullets.firstEnemy.every((other) => {
      const there = middle(other);
      return other === bullet || Math.hypot(at.x - there.x, at.y - there.y) > margin;
    });
    return inView && clearOfMech && clearOfBullets;
  });
  if (!lone) throw new Error('no bullet on its own in view');
  const at = middle(lone);
  const pink = rgb(tuning.bullets.enemyColor);
  expect(near(await colourAt(page, await toPage(page, at.x, at.y)), pink)).toBe(true);

  // Halfway through the glow, at right angles to the bullet's path so the
  // half step of doubt does not matter: redder than the floor beside it,
  // dimmer than the bullet.
  const length = Math.hypot(lone.x - lone.prevX, lone.y - lone.prevY);
  const sideways = { x: -(lone.y - lone.prevY) / length, y: (lone.x - lone.prevX) / length };
  const out = (lone.radius + glow) / 2;
  const [red, green] = await colourAt(
    page,
    await toPage(page, at.x + sideways.x * out, at.y + sideways.y * out),
  );
  // The floor is lit and worn unevenly, so it is read just outside the glow.
  const outside = glow * 1.5;
  const floor = await colourAt(
    page,
    await toPage(page, at.x + sideways.x * outside, at.y + sideways.y * outside),
  );
  expect(red).toBeGreaterThan((floor[0] ?? 0) + 20);
  expect(red).toBeLessThan((pink[0] ?? 0) - 60);
  expect(red).toBeGreaterThan((green ?? 0) + 15);
  expect(errors).toEqual([]);
});
