import { describe, expect, it, vi } from 'vitest';
import * as z from 'zod';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { emptySave, SaveSchema, type Save } from '../../src/save/record';
import { LiveSettings } from '../../src/save/liveSettings';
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
    for (const source of ['enemy', 'elite'] as const) loot[source].chance = 0;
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
      level: 0,
      build: first.world().player.build,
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

    // The fight's prize may have laid a part down: this is about the one dropped here.
    world().floor.items.length = 0;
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
      // The record now also notes how a lost run ended and how much the mech was exposed (launch words).
      past: [
        {
          seed: 7,
          won: how === 'won',
          sector: 1,
          steps,
          kills,
          level: 0,
          buildId: null,
          quit: how === 'lost',
          exposure: 0,
        },
      ],
    });
  });

  it('keeps its threat level and its build, and a win at that level counts for the build', () => {
    const shelf = memory();
    const first = page(shelf);
    first.saves.newRun({ seed: 7, level: 3, buildId: 'light' });
    first.press();
    const { saves, world, press } = page(shelf);
    expect(saves.waiting()?.level).toBe(3);
    expect(saves.won()).toEqual({});
    saves.continueRun();
    expect(world().run).toMatchObject({ level: 3, buildId: 'light' });
    expect(world().threat).toEqual(first.world().threat);
    endRun(world(), world().run!, 'won');
    for (let i = 0; i < 5; i++) press();
    expect(page(shelf).saves.won()).toEqual({ light: 3 });
    expect(page(shelf).saves.totals().past[0]).toMatchObject({ level: 3, buildId: 'light' });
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
  it('keeps the couplings you find, once for each run you make them in', () => {
    const shelf = memory();
    const { saves, world, press, look } = page(shelf);
    saves.newRun({ seed: 7 });
    world().player.build.rightArm = 'charge-lance';
    dropPart(world().floor, 'arc-blade', world().player, false, world().tuning.salvage);
    press({ interact: true });
    expect(saves.couplings()).toEqual({});
    press({ confirm: true });
    expect(saves.couplings()).toEqual({ longedge: 1 });
    press({ leave: true });
    for (let i = 0; i < 60; i++) press();
    look();
    expect(written(shelf).couplings).toEqual({ longedge: 1 });
    // The next page knows of it before anything is played.
    expect(page(shelf).saves.couplings()).toEqual({ longedge: 1 });
  });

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

    // The fight's prize may have laid a part down: this is about the one dropped here.
    world().floor.items.length = 0;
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

  it('never touched go on following how they begin', () => {
    const shelf = memory();
    page(shelf).saves.keepSettings({ volume: 0.3 });
    // As when the system asks for less motion from now on.
    const Later = Settings.extend({ shake: z.boolean().default(false) });
    expect(page(shelf).saves.settings(Later)).toEqual({ volume: 0.3, shake: false });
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

describe('two tabs', () => {
  it('add to one record, and neither brings back what the other has ended', () => {
    const shelf = memory();
    const one = page(shelf);
    one.saves.newRun({ seed: 7 });
    one.press();
    const two = page(shelf);
    expect(two.saves.waiting()).toMatchObject({ seed: 7 });
    endRun(one.world(), one.world().run!, 'won');
    one.press();
    // The browser tells the second tab that the record has changed.
    two.store.reread();
    expect(two.saves.waiting()).toBeNull();
    two.saves.keepSettings({ volume: 0.1 });
    expect(written(shelf)).toMatchObject({
      runs: 1,
      wins: 1,
      run: null,
      settings: { volume: 0.1 },
    });
  });
});

describe('a run that another tab has ended or replaced', () => {
  /** Two pages on one shelf. Each is told of what the other writes, as the browser does. */
  const tabs = () => {
    const shelf = memory();
    const [a, b] = [page(shelf), page(shelf)];
    const tell = (): void => [a, b].forEach(({ store }) => store.reread());
    return { shelf, a, b, tell };
  };
  const move = ({ world, press }: ReturnType<typeof page>): void => {
    visit(world(), 0, 'bay');
    press();
  };

  it('is not brought back by the tab that still plays it, nor counted twice', () => {
    const { shelf, a, b, tell } = tabs();
    a.saves.newRun({ seed: 7 });
    a.press();
    tell();
    expect(b.saves.continueRun()).toBe(true);
    b.press();
    expect(b.saves.isKept()).toBe(true);
    endRun(b.world(), b.world().run!, 'won');
    b.press();
    tell();
    expect(a.saves.isKept()).toBe(false);
    move(a);
    expect(written(shelf).run).toBeNull();
    endRun(a.world(), a.world().run!, 'won');
    a.press();
    expect(written(shelf)).toMatchObject({ runs: 1, wins: 1, run: null });
  });

  it('is not put back to where it was left by the tab it was left in', () => {
    const { shelf, a, b, tell } = tabs();
    a.saves.newRun({ seed: 7 });
    a.press();
    tell();
    b.saves.continueRun();
    tell();
    // From the moment it is taken up, not only from its next save.
    expect([a.saves.isKept(), b.saves.isKept()]).toEqual([false, true]);
    visit(b.world(), 1, 'bay');
    b.press();
    tell();
    move(a);
    expect(written(shelf).run?.state.run.sector).toBe(1);
  });

  it('stays as it is when a page that was opened before it begins to play', () => {
    const { shelf, a, b, tell } = tabs();
    // Opened in the background, so its first step is yet to come.
    b.saves.newRun({ seed: 9 });
    b.store.write();
    tell();
    a.saves.newRun({ seed: 7 });
    a.press();
    tell();
    b.press();
    expect(b.saves.isKept()).toBe(false);
    expect(written(shelf).run?.state.run.seed).toBe(7);
  });

  it('is not pushed out by the same seed again after the end of another', () => {
    const { shelf, a, b, tell } = tabs();
    a.saves.newRun({ seed: 7 });
    a.press();
    tell();
    b.saves.newRun({ seed: 8 });
    b.press();
    tell();
    endRun(a.world(), a.world().run!, 'lost');
    a.press();
    a.saves.again();
    a.press();
    expect(a.world().run!.seed).toBe(7);
    expect(written(shelf).run?.state.run.seed).toBe(8);
    // With none waiting, it is kept as any run is.
    endRun(b.world(), b.world().run!, 'lost');
    b.press();
    b.saves.again();
    b.press();
    expect(written(shelf).run?.state.run.seed).toBe(8);
    expect(b.saves.isKept()).toBe(true);
    // Also in the tab whose last one was not, once the way is free.
    endRun(b.world(), b.world().run!, 'lost');
    b.press();
    tell();
    a.saves.again();
    a.press();
    expect(a.saves.isKept()).toBe(true);
    expect(written(shelf).run?.state.run.seed).toBe(7);
  });

  it('leaves the newer run alone, also one on the same seed', () => {
    const { shelf, a, b, tell } = tabs();
    b.saves.newRun({ seed: 8 });
    b.press();
    tell();
    a.saves.newRun({ seed: 8 });
    a.press();
    tell();
    const own = written(shelf).run;
    expect(b.saves.isKept()).toBe(false);
    move(b);
    endRun(b.world(), b.world().run!, 'lost');
    b.press();
    expect(written(shelf)).toMatchObject({ runs: 0, run: own });
    tell();
    expect(a.saves.isKept()).toBe(true);
  });
});

describe('the settings in force', () => {
  const live = (shelf: Shelf) => {
    const { saves, store } = page(shelf);
    const tuning = defaultTuning();
    const told: object[] = [];
    const settings = new LiveSettings(saves, tuning, (change) => told.push(change));
    return { settings, store, tuning, told };
  };

  it('are kept one by one, as you change them', () => {
    const shelf = memory();
    const { settings } = live(shelf);
    settings.write({ volume: 0.3 });
    expect(written(shelf).settings).toEqual({ volume: 0.3 });
    settings.write({ music: 0.5 });
    expect(written(shelf).settings).toEqual({ volume: 0.3, music: 0.5 });
  });

  it('take over from another tab only what it has changed', () => {
    const shelf = memory();
    const [here, there] = [live(shelf), live(shelf)];
    // As a slider of the debug panel does.
    here.tuning.enemies.bulletSpeed = 0.5;
    there.store.write();
    here.store.reread();
    here.settings.reread();
    expect(here.told).toEqual([]);
    there.settings.write({ quality: 'low', volume: 0.2 });
    here.store.reread();
    here.settings.reread();
    expect(here.told).toEqual([{ quality: 'low', volume: 0.2 }]);
    expect(here.settings.read()).toEqual(there.settings.read());
    expect(here.tuning.enemies.bulletSpeed).toBe(0.5);
    expect(here.tuning.sound.volume).toBe(there.tuning.sound.volume);
  });

  it('come back after the debug panel has put every number to its default', () => {
    const { settings, tuning, told } = live(memory());
    settings.write({ assist: 0.7 });
    told.length = 0;
    tuning.enemies.bulletSpeed = 1;
    settings.restore();
    expect(tuning.enemies.bulletSpeed).toBe(0.7);
    // The picture's quality is not a number in the panel, so nothing is told of it.
    expect(told).toEqual([]);
  });
});

describe('leaving a run', () => {
  it('says whether it will still be there: not one from a link, nor the sandbox', () => {
    const shelf = memory();
    const { saves, press } = page(shelf);
    saves.newRun({ seed: 7 });
    expect(saves.isKept()).toBe(false);
    press();
    expect(saves.isKept()).toBe(true);
    saves.newRun({ seed: 9, keeping: 'codex' });
    press();
    expect(saves.waiting()).toMatchObject({ seed: 7 });
    expect(saves.isKept()).toBe(false);
    saves.newRun({ seed: 9, mode: 'sandbox' });
    expect(saves.isKept()).toBe(false);
  });

  it('takes what the last fight had done with it', () => {
    const { saves, world, press } = page(memory());
    saves.newRun({ seed: 7 });
    press();
    const { enemies } = saves.counts();
    world().tally.killsOf.husk = 3;
    expect(saves.counts().enemies.husk).toBe((enemies.husk ?? 0) + 3);
    saves.leave();
    expect(saves.counts().enemies).toEqual(enemies);
    expect(saves.continueRun()).toBe(true);
    expect(saves.counts().enemies).toEqual(enemies);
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
