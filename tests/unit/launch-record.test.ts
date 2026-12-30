import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { launchFacts } from '../../src/launch/facts';
import { Saves } from '../../src/save/saves';
import { SaveStore } from '../../src/save/saveStore';
import { endRun } from '../../src/sim/run';
import type { World } from '../../src/sim/world';
import { memory } from './shelves';

const content = loadBuiltInContent();

/** A page's saves, and the world each new run makes. */
function page() {
  const store = new SaveStore(() => memory());
  const worlds: World[] = [];
  const saves = new Saves(store, { tuning: defaultTuning(), content }, (world) =>
    worlds.push(world),
  );
  return { saves, worlds };
}

describe('what a finished run leaves for the launch words', () => {
  it('notes a run ended from the menu, and no enemy', () => {
    const { saves, worlds } = page();
    saves.newRun({ seed: 3, buildId: 'start' });
    const world = worlds[0]!;
    endRun(world, world.run!, 'lost');
    saves.step();
    const { past, runs } = saves.totals();
    expect(past[0]).toMatchObject({ quit: true });
    expect(past[0]?.by).toBeUndefined();
    expect(launchFacts(past, runs, content)).toMatchObject({ ending: 'ended', enemy: null });
  });

  it('notes what destroyed a mech that was put down, and where', () => {
    const { saves, worlds } = page();
    saves.newRun({ seed: 3, buildId: 'start' });
    const world = worlds[0]!;
    const [ram] = [...content.enemies.values()].filter(({ name }) => name === 'Ram');
    world.player.armour.downFor = 0;
    world.run!.stats.lastHit = { kind: 'body', enemyId: ram!.id };
    endRun(world, world.run!, 'lost');
    saves.step();
    const { past, runs } = saves.totals();
    expect(past[0]).toMatchObject({ quit: false, by: ram!.id, sector: 1 });
    expect(launchFacts(past, runs, content)).toMatchObject({
      ending: 'lost',
      enemy: 'a Ram',
      place: content.sectors[0]?.name,
    });
  });

  it('notes a won run, and a first launch is before any run is recorded', () => {
    const { saves, worlds } = page();
    expect(launchFacts(saves.totals().past, saves.totals().runs, content).ending).toBe('first');
    saves.newRun({ seed: 3, buildId: 'start' });
    const world = worlds[0]!;
    endRun(world, world.run!, 'won');
    saves.step();
    const { past, runs } = saves.totals();
    expect(launchFacts(past, runs, content).ending).toBe('won');
  });

  it('saves the run as soon as it is made, so that one left in its launch can be taken up', () => {
    const { saves } = page();
    saves.newRun({ seed: 41, buildId: 'start' });
    expect(saves.waiting()).toBeNull();
    saves.step();
    expect(saves.waiting()?.seed).toBe(41);
  });
});
