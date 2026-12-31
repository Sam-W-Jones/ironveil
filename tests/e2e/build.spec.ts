import { expect, test } from 'playwright/test';
import parts from '../../src/data/parts.json' with { type: 'json' };
import patterns from '../../src/data/patterns.json' with { type: 'json' };
import { oneShot, quietRoom, start, state, waitSteps } from './game';

/** The start build in builds.json. */
const START = {
  core: 'fission-core',
  legs: 'biped-legs',
  leftArm: 'autocannon',
  rightArm: null,
  head: null,
  back: null,
};

/** What the state says of a mech with no arm that works. */
const NO_GUNS = { leftArm: null, rightArm: null, head: null, back: null };

test('the panel fits a part in each slot, and each arm fires its own gun', async ({ page }) => {
  const errors = await start(page, '&debug=1');
  await quietRoom(page);
  const panel = page.locator('#debug-panel');
  expect((await state(page)).build).toEqual(START);
  await expect(panel.getByLabel('build.leftArm')).toHaveValue('autocannon');
  await expect(panel.getByLabel('build.rightArm')).toHaveValue('');
  // The core and legs cannot be emptied, and every part of a kind can be fitted:
  // those in parts.json, then the ones made from them with a modifier. The
  // upgraded ones of each follow it.
  const idsOf = (slot: string) => parts.filter((part) => part.slot === slot).map(({ id }) => id);
  const optionsOf = async (label: string, plain: string[]) => {
    const listed = await panel.getByLabel(label).locator('option').allTextContents();
    const all = listed.filter((id) => !id.includes('^'));
    let last = '';
    for (const id of listed) {
      const [from, upgrade] = id.split('^');
      if (upgrade) expect(from).toBe(last);
      else last = id;
    }
    expect(all.slice(0, plain.length)).toEqual(plain);
    const made = all.slice(plain.length);
    expect(made.length).toBeGreaterThan(0);
    for (const id of made) expect(plain).toContain(id.split('+')[0]);
  };
  await optionsOf('build.core', idsOf('core'));
  await optionsOf('build.leftArm', ['empty', ...idsOf('arm')]);

  expect(await oneShot(page)).toBe(1);

  const pellets = patterns.find(({ id }) => id === 'scattergun')!.bulletsPerVolley;
  // The scattergun fires several at once, two shots a second.
  await panel.getByLabel('build.leftArm').selectOption('scattergun');
  await expect.poll(async () => (await state(page)).build.leftArm).toBe('scattergun');
  expect((await state(page)).mech.guns.leftArm).toEqual({
    patternId: 'scattergun',
    family: 'gun',
    fireRate: 2,
    heatPerShot: 12,
    barrelLength: 16,
    charge: null,
    single: false,
  });
  // The picker lets go, so the keys go back to the game.
  await expect(panel.getByLabel('build.leftArm')).not.toBeFocused();
  expect(pellets).toBeGreaterThan(1);
  expect(await oneShot(page)).toBe(pellets);

  // Both arms fire from the one button: the pellets and an autocannon round.
  await panel.getByLabel('build.rightArm').selectOption('autocannon');
  await expect.poll(async () => (await state(page)).build.rightArm).toBe('autocannon');
  expect(await oneShot(page)).toBe(pellets + 1);
  // The mech now has a gun on each side, and the stage draws neither arm dark.
  // (The stage's report cannot say whether an arm is drawn at all: see the
  // report to the maintainers. The guns in the state stand in for it.)
  const armed = await state(page);
  expect(armed.mech.guns.rightArm).not.toBeNull();
  expect(armed.picture.fight.mech.dark).not.toContain('rightArm');

  // Empty arms fire nothing.
  await panel.getByLabel('build.leftArm').selectOption('');
  await panel.getByLabel('build.rightArm').selectOption('');
  await expect.poll(async () => (await state(page)).mech.guns).toEqual(NO_GUNS);
  expect(await oneShot(page)).toBe(0);
  expect((await state(page)).mech.guns).toEqual(NO_GUNS);
  expect(errors).toEqual([]);
});

test('a focused picker leaves letters to the game, not to choosing a part', async ({ page }) => {
  const errors = await start(page, '&debug=1');
  const picker = page.getByLabel('build.leftArm');
  // Once the panel shows the build: it leaves a focused picker alone.
  await expect(picker).toHaveValue('autocannon');
  await picker.focus();
  const before = (await state(page)).player;
  // S would jump to the scattergun by name. Held for a few steps, it walks
  // the mech down instead.
  await page.keyboard.down('KeyS');
  const after = (await waitSteps(page, 5)).player;
  await page.keyboard.up('KeyS');
  await page.keyboard.press('KeyA');
  await expect(picker).toHaveValue('autocannon');
  expect((await state(page)).build.leftArm).toBe('autocannon');
  expect(after.y).toBeGreaterThan(before.y);
  expect(errors).toEqual([]);
});

test('?build= picks a build from builds.json, and an unknown one warns', async ({ page }) => {
  const errors = await start(page, '&build=start');
  expect((await state(page)).build).toEqual(START);
  expect(errors).toEqual([]);

  const warnings: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'warning' && message.text().includes('build')) {
      warnings.push(message.text());
    }
  });
  const more = await start(page, '&build=nope');
  expect((await state(page)).build).toEqual(START);
  expect(warnings).toEqual(['no build "nope" in builds.json: starting with the default']);
  expect(more).toEqual([]);
});
