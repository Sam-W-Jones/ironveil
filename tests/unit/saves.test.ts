import { describe, expect, it, vi } from 'vitest';
import * as z from 'zod';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { emptySave, SaveSchema, type Save } from '../../src/save/record';
import { Saves, type NewRun } from '../../src/save/saves';
import { SaveStore, type Shelf } from '../../src/save/saveStore';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { endRun, visit } from '../../src/sim/run';
import { dropPart } from '../../src/sim/salvage';
import { step, type World } from '../../src/sim/world';
import { playRun } from './runBot';
import { roomOf, routeTo, standInDoor, startFight, win } from './runWorlds';
import { memory } from './shelves';

/** The saves as the game uses them: what they put on the screen, on a shelf that lasts from one page to the next. */

const KEY = 'ironveil.save';

/** A page of the game: the saves, and the world being played. */
function page(shelf: Shelf | null, content = loadBuiltInContent()) {
  // Nothing is left to chance: no part drops but those a test drops.
  for (const loot of content.loot.values()) {
    for (const source of ['enemy', 'clear', 'elite'] as const) loot[source].chance = 0;
  }
  const store = new SaveStore(() => {
    if (!shelf) throw new Error('denied');
    return shelf;
  });
  const now: { world: World | null; start: NewRun | null } = { world: null, start: null };
  const saves = new Saves(store, { tuning: defaultTuning(), content }, (world, start) => {
    world.invulnerable = true;
    Object.assign(now, { world, start });
  });
  const world = (): World => now.world!;
  /** One frame of one step, with these keys. */
  const press = (keys: Partial<PlayerInput> = {}): void => {
    step(world(), { ...NO_INPUT, ...keys });
    saves.step();
    saves.flush();
  };
  /** Tells the saves of what a helper has done to the world without them. */
  const look = (): void => {
    saves.step();
    saves.flush();
  };
  return { saves, store, world, start: () => now.start, press, look };
}

/** What lies on a shelf, read as the next page would. */
const written = (shelf: { held: Record<string, string> }): Save =>
  SaveSchema.parse(JSON.parse(shelf.held[KEY] ?? '{}'));

/** What must come back. */
const seen = ({ run, player, tick }: World) => ({
  tick,
  run: run && { ...run, loot: run.loot.state },
  player,
});

describe('a run on the shelf', () => {
  it('is there from its first step, and comes back on the next page as it was', () => {
    const shelf = memory();
    const first = page(shelf);
    expect(first.saves.waiting()).toBeNull();
    first.saves.newRun({ seed: 7 });
    first.press();
    const next = page(shelf);
    expect(next.saves.waiting()).toEqual({
      seed: 7,
      sector: 1,
      sectors: 3,
      place: 'Upper Yards',
      steps: 1,
      kills: 0,
    });
    expect(next.saves.continueRun()).toBe(true);
    expect(seen(next.world())).toEqual(seen(first.world()));
  });

  it('is as it was at the last calm moment after a thousand steps and more of play', () => {
    const shelf = memory();
    const first = page(shelf);
    first.saves.newRun({ seed: 11 });
    playRun(first.world(), { maxSteps: 60 * 90, onStep: first.look });
    // On to a calm moment, whatever is happening now.
    if (first.world().run!.phase === 'fighting') win(first.world());
    first.look();
    expect(first.world().tick).toBeGreaterThan(1000);
    expect(first.world().run!.stats.roomsCleared).toBeGreaterThan(1);
    const next = page(shelf);
    expect(next.saves.continueRun()).toBe(true);
    expect(seen(next.world())).toEqual(seen(first.world()));
    // And both go on alike.
    for (const { world } of [first, next]) playRun(world(), { maxSteps: 600 });
    expect(seen(next.world())).toEqual(seen(first.world()));
  });

  it('is written on arriving, on winning, after a refit, and never in between', () => {
    const shelf = memory();
    const { saves, world, press, look } = page(shelf);
    saves.newRun({ seed: 7 });
    press();
    const at = (): number => written(shelf).run!.state.tick;
    expect(at()).toBe(world().tick);
    let writes = shelf.writes;
    for (let i = 0; i < 100; i++) press();
    expect(shelf.writes).toBe(writes);

    const [side] = routeTo(world().run!, roomOf(world().run!, 'boss')!);
    standInDoor(world(), side!);
    press();
    while (world().run!.transition) press();
    expect(shelf.writes).toBe(writes + 1);
    expect(at()).toBe(world().tick);
    expect(written(shelf).run!.state.run.roomId).toBe(world().run!.roomId);

    visit(world(), 0, 'fight');
    press();
    startFight(world());
    writes = shelf.writes;
    for (let i = 0; i < 200; i++) press();
    expect(world().run!.phase).toBe('fighting');
    expect(shelf.writes).toBe(writes);
    win(world());
    look();
    expect(shelf.writes).toBe(writes + 1);
    expect(written(shelf).run!.state.run.phase).toBe('cleared');

    dropPart(world().floor, 'scattergun', world().player, false, world().tuning.salvage);
    press();
    expect(written(shelf).run!.state.floor.items).toHaveLength(1);
    writes = shelf.writes;
    press({ interact: true });
    press({ pickSlot: 'leftArm' });
    press({ browse: 1 });
    press({ confirm: true });
    expect(world().player.build.leftArm).toBe('scattergun');
    press({ leave: true });
    while (world().refit) {
      expect(shelf.writes).toBe(writes);
      press();
    }
    expect(shelf.writes).toBe(writes + 1);
    expect(written(shelf).run!.state.player.build.leftArm).toBe('scattergun');
  });

  it('is written on arriving, and after a refit, even if the trigger is never let go', () => {
    const shelf = memory();
    const { saves, world, press } = page(shelf);
    const fire = { fire: true, aimAt: { x: 0, y: 0 } };
    saves.newRun({ seed: 7 });
    press(fire);
    visit(world(), 0, 'fight');
    for (let i = 0; i < 40; i++) press(fire);
    expect(written(shelf).run!.state.run.roomId).toBe(world().run!.roomId);
    visit(world(), 0, 'bay');
    for (let i = 0; i < 40; i++) press(fire);
    press({ ...fire, interact: true });
    press({ ...fire, confirm: true });
    press({ ...fire, leave: true });
    while (world().refit) press(fire);
    expect(world().playerBullets.count).toBeGreaterThan(0);
    expect(written(shelf).run!.state.run.stats.partsFitted).toBe(1);
    expect(written(shelf).run!.state.player.build).toEqual(world().player.build);
  });

  it('is written once a frame, however many steps the frame took', () => {
    const shelf = memory();
    const { saves, world } = page(shelf);
    saves.newRun({ seed: 7 });
    for (const kind of ['fight', 'bay', 'boss'] as const) {
      visit(world(), 0, kind);
      step(world(), NO_INPUT);
      saves.step();
    }
    expect(shelf.writes).toBe(0);
    saves.flush();
    saves.flush();
    expect(shelf.writes).toBe(1);
  });

  it.each(['lost', 'won'] as const)('is gone once it is %s, and counted', (how) => {
    const shelf = memory();
    const { saves, world, press } = page(shelf);
    saves.newRun({ seed: 7 });
    press();
    endRun(world(), world().run!, how);
    for (let i = 0; i < 5; i++) press();
    const next = page(shelf);
    expect(next.saves.waiting()).toBeNull();
    expect(next.saves.continueRun()).toBe(false);
    const { steps, kills } = world().run!.stats;
    expect(next.saves.totals()).toEqual({
      runs: 1,
      wins: how === 'won' ? 1 : 0,
      best: how === 'won' ? steps : null,
      past: [{ seed: 7, won: how === 'won', sector: 1, steps, kills }],
    });
  });

  it('is not offered once the content has changed', () => {
    const shelf = memory();
    const first = page(shelf);
    first.saves.newRun({ seed: 7 });
    first.press();
    const changed = loadBuiltInContent();
    Object.assign(changed.enemies.get('husk')!, { health: 11 });
    const next = page(shelf, changed);
    expect(next.saves.waiting()).toBeNull();
    expect(next.saves.continueRun()).toBe(false);
    // One made of the same content can still take it up.
    expect(page(shelf).saves.waiting()).not.toBeNull();
  });

  it('is dropped, and the game goes on, when its inside is spoilt', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const shelf = memory();
    const first = page(shelf);
    first.saves.newRun({ seed: 7 });
    first.press();
    const save = JSON.parse(shelf.held[KEY]!) as { run: { state: { run: { map: unknown } } } };
    save.run.state.run.map = { rooms: [] };
    shelf.held[KEY] = JSON.stringify(save);
    const next = page(shelf);
    expect(next.saves.waiting()).not.toBeNull();
    expect(next.saves.continueRun()).toBe(false);
    expect(next.saves.waiting()).toBeNull();
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});

describe('beginning again', () => {
  const build = { ...loadBuiltInContent().builds.values().next().value!.slots };

  it('on the same seed starts from the same build, after continuing too', () => {
    const shelf = memory();
    const first = page(shelf);
    first.saves.newRun({ seed: 7, build: { ...build, head: null } });
    first.press();
    const next = page(shelf);
    next.saves.continueRun();
    next.world().player.build.head = 'scanner';
    next.saves.again();
    expect(next.start()).toMatchObject({ seed: 7 });
    expect(next.world().player.build.head).toBeNull();
    expect(next.world().run!.seed).toBe(7);
  });

  it('after a typed seed leaves the saved run alone, until the seed is another', () => {
    const shelf = memory();
    const first = page(shelf);
    first.saves.newRun({ seed: 7 });
    first.press();
    const next = page(shelf);
    next.saves.newRun({ seed: 9, keeping: 'codex' });
    next.press();
    next.saves.again();
    next.press();
    expect(next.world().run!.seed).toBe(9);
    expect(next.saves.waiting()).toMatchObject({ seed: 7 });
    next.saves.again(12);
    next.press();
    expect(next.saves.waiting()).toMatchObject({ seed: 12 });
  });
});

describe('what you have met', () => {
  it('counts the parts a run starts with, those you fit, and the enemies you destroy', () => {
    const shelf = memory();
    const { saves, world, press, look } = page(shelf);
    saves.newRun({ seed: 7 });
    const { build } = world().player;
    const start: Record<string, number> = {};
    for (const id of Object.values(build)) if (id !== null) start[id] = (start[id] ?? 0) + 1;
    expect(saves.counts()).toEqual({ parts: start, enemies: {} });
    visit(world(), 0, 'fight');
    win(world());
    look();
    const { kills } = world().run!.stats;
    const total = Object.values(saves.counts().enemies).reduce((sum, times) => sum + times, 0);
    expect(kills).toBeGreaterThan(0);
    expect(total).toBe(kills);
    expect(written(shelf).enemies).toEqual(saves.counts().enemies);

    dropPart(world().floor, 'scattergun', world().player, false, world().tuning.salvage);
    press({ interact: true });
    press({ confirm: true });
    // Known at once, and written once the bay has closed.
    expect(saves.counts().parts['scattergun']).toBe(1 + (start['scattergun'] ?? 0));
    expect(written(shelf).parts).toEqual(start);
    press({ leave: true });
    while (world().refit) press();
    expect(written(shelf).parts).toEqual(saves.counts().parts);
  });

  it('counts nothing twice when a run is taken up again, nor a fight left halfway', () => {
    const shelf = memory();
    const first = page(shelf);
    first.saves.newRun({ seed: 7 });
    first.press();
    visit(first.world(), 0, 'fight');
    first.press();
    startFight(first.world());
    while (first.world().run!.stats.kills === 0) {
      for (const enemy of first.world().enemies.slice(0, 1)) enemy.harm = 1e9;
      first.press();
    }
    expect(Object.keys(first.saves.counts().enemies)).toHaveLength(1);
    const next = page(shelf);
    expect(next.saves.counts().enemies).toEqual({});
    next.saves.continueRun();
    next.press();
    win(next.world());
    next.look();
    const total = Object.values(next.saves.counts().enemies).reduce((sum, n) => sum + n, 0);
    expect(total).toBe(next.world().run!.stats.kills);
    expect(next.saves.counts().parts).toEqual(first.saves.counts().parts);
  });

  it('counts on a typed seed too, but makes no record of the run', () => {
    const shelf = memory();
    const { saves, world, press, look } = page(shelf);
    saves.newRun({ seed: 9, keeping: 'codex' });
    visit(world(), 0, 'fight');
    win(world());
    look();
    endRun(world(), world().run!, 'won');
    press();
    expect(written(shelf)).toEqual({ ...emptySave(), ...saves.counts() });
    expect(Object.keys(saves.counts().enemies)).not.toHaveLength(0);
  });

  it('counts nothing in the sandbox, whatever it is asked to keep', () => {
    const shelf = memory();
    const { saves, world, press } = page(shelf);
    saves.newRun({ seed: 9, mode: 'sandbox', keeping: 'run' });
    for (let i = 0; i < 400; i++) {
      for (const enemy of world().enemies) enemy.harm = 1e9;
      press();
    }
    expect(world().tally.kills).toBeGreaterThan(0);
    expect(shelf.writes).toBe(0);
    expect(saves.counts()).toEqual({ parts: {}, enemies: {} });
  });
});

describe('the settings', () => {
  const Settings = z.object({
    volume: z.number().min(0).max(1).catch(0.8).default(0.8),
    shake: z.boolean().default(true),
  });

  it('come back as they were kept, and as they begin when they never were', () => {
    const shelf = memory();
    const { saves } = page(shelf);
    expect(saves.settings(Settings)).toEqual({ volume: 0.8, shake: true });
    saves.keepSettings({ volume: 0.3, shake: false });
    expect(page(shelf).saves.settings(Settings)).toEqual({ volume: 0.3, shake: false });
  });

  it('that no longer make sense are as they begin', () => {
    const { saves } = page(memory());
    saves.keepSettings({ volume: 7, shake: true });
    expect(saves.settings(Settings)).toEqual({ volume: 0.8, shake: true });
    saves.keepSettings({ shake: 'often' });
    expect(saves.settings(Settings)).toEqual({ volume: 0.8, shake: true });
  });

  it('kept in the middle of a fight leave the saved run and counts as they were', () => {
    const shelf = memory();
    const { saves, world, press } = page(shelf);
    saves.newRun({ seed: 7 });
    press();
    visit(world(), 0, 'fight');
    press();
    startFight(world());
    for (const enemy of world().enemies) enemy.harm = 1e9;
    press();
    const before = written(shelf);
    saves.keepSettings({ shake: false });
    expect(written(shelf)).toEqual({ ...before, settings: { shake: false } });
  });
});

describe('a browser that keeps nothing', () => {
  it('still plays, and remembers until the page closes', () => {
    const { saves, world, press } = page(null);
    saves.newRun({ seed: 7 });
    press();
    expect(saves.works).toBe(false);
    expect(saves.waiting()).toMatchObject({ seed: 7 });
    saves.keepSettings({ shake: false });
    endRun(world(), world().run!, 'lost');
    press();
    expect(saves.totals().runs).toBe(1);
    expect(saves.waiting()).toBeNull();
  });

  it('that fills up halfway keeps what it had', () => {
    const shelf = memory();
    const { saves, world, press } = page(shelf);
    saves.newRun({ seed: 7 });
    press();
    const held = shelf.held[KEY];
    shelf.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    visit(world(), 0, 'bay');
    press();
    expect(saves.works).toBe(false);
    expect(shelf.held[KEY]).toBe(held);
  });
});
