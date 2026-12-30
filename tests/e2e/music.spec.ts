import { expect, test, type Page } from 'playwright/test';
import { open, state, tuning } from './game';
import { goTo, untilRun } from './run';

const poll = <T>(read: () => Promise<T>) => expect.poll(read, { intervals: [50] });
const sound = async (page: Page) => (await state(page)).sound;
const music = async (page: Page) => (await sound(page)).music!;
const upLayers = async (page: Page) =>
  Object.entries((await music(page)).layers)
    .filter(([, up]) => up)
    .map(([name]) => name);

/** A run, with the sound started by a key the game does not use. */
async function startRun(page: Page): Promise<string[]> {
  const errors = await open(page, 'seed=7&debug=1');
  await page.keyboard.press('KeyQ');
  await poll(async () => (await sound(page)).context).toBe('running');
  return errors;
}

test('one layer plays while it is quiet, two once a fight locks, and all three for a boss', async ({
  page,
}) => {
  const errors = await startRun(page);
  await poll(() => upLayers(page)).toEqual(['bass']);
  await poll(async () => (await music(page)).notes).toBeGreaterThan(0);
  expect((await music(page)).sector).toBe('upper-yards');

  // Go into a fight, and wait for its doors to lock.
  await goTo(page, 0, 'fight');
  await untilRun(page, 'the doors lock', (run) => run.phase === 'fighting');
  await poll(() => upLayers(page)).toEqual(['bass', 'pulse']);

  // Layers change on the bar: the bar count only ever goes up, and the music never stops.
  const bar = (await music(page)).bar;
  await poll(async () => (await music(page)).bar).toBeGreaterThan(bar);

  await goTo(page, 0, 'boss');
  await untilRun(page, 'the boss fight', (run) => run.phase === 'fighting');
  await poll(() => upLayers(page)).toEqual(['bass', 'pulse', 'high']);

  // Another sector's score takes over, at a bar line.
  await goTo(page, 1, 'start');
  await poll(async () => (await music(page)).sector).toBe('middle-halls');
  await poll(() => upLayers(page)).toEqual(['bass']);

  // However much plays, it stays inside its node budget.
  const now = await music(page);
  expect(now.nodes).toBeLessThanOrEqual(tuning.music.maxNodes);
  expect(now.skipped).toBe(0);
  expect(errors).toEqual([]);
});

test('music has a volume of its own, and the mute and the effects volume work beside it', async ({
  page,
}) => {
  const errors = await startRun(page);
  const volumeIs = (read: () => Promise<number>, want: number) =>
    poll(async () => Math.abs((await read()) - want) < 0.01).toBe(true);
  const musicVolume = async () => (await music(page)).volume;
  await volumeIs(musicVolume, tuning.music.volume);

  await page.getByLabel('music.volume', { exact: true }).fill('0.1');
  await volumeIs(musicVolume, 0.1);
  // The effects volume leaves the music alone.
  await page.getByLabel('sound.effects', { exact: true }).fill('0.25');
  await volumeIs(async () => (await sound(page)).effects, 0.25);
  expect((await music(page)).volume).toBeCloseTo(0.1, 2);

  // Muted, the music's own gain falls silent, and no new notes start.
  const mute = page.getByRole('checkbox', { name: 'muted' });
  await mute.check();
  await volumeIs(musicVolume, 0);
  await volumeIs(async () => (await sound(page)).volume, 0);
  const notes = (await music(page)).notes;
  await page.waitForTimeout(1200);
  expect((await music(page)).notes).toBe(notes);
  const bar = (await music(page)).bar;
  await mute.uncheck();
  await volumeIs(musicVolume, 0.1);
  // The bars never stopped counting, and notes start again.
  await poll(async () => (await music(page)).notes).toBeGreaterThan(notes);
  expect((await music(page)).bar).toBeGreaterThanOrEqual(bar);
  expect(errors).toEqual([]);
});
