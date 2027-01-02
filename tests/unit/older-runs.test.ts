import { describe, expect, it } from 'vitest';
import { defaultTuning } from '../../src/config/tuning';
import { loadBuiltInContent } from '../../src/data/content';
import { fingerprint, SaveSchema } from '../../src/save/record';
import { Saves, textOf } from '../../src/save/saves';
import { SaveStore } from '../../src/save/saveStore';
import { NO_INPUT } from '../../src/sim/player';
import { takeSnapshot } from '../../src/sim/snapshot';
import { step, type World } from '../../src/sim/world';
import liveRun from './live-run.json';
import { makeRun } from './runWorlds';
import { memory } from './shelves';

/**
 * A run saved by the game as it was online on 1 Jan 2027, with a lance and a pile
 * driver drawn back at the time, and a modifier the lance can no longer have.
 */

/** A page of the game that finds that run on its shelf. */
function page() {
  const shelf = memory({ 'ironveil.save': JSON.stringify({ run: liveRun }) });
  const content = loadBuiltInContent();
  const store = new SaveStore(() => shelf);
  let world: World | null = null;
  const saves = new Saves(store, { tuning: defaultTuning(), content }, (made) => (world = made));
  return { shelf, saves, content, world: () => world! };
}

/** Every name of a field in a state, with what it is in. */
const fields = (value: unknown, path = ''): string[] =>
  value === null || typeof value !== 'object' || Array.isArray(value)
    ? [path]
    : Object.entries(value).flatMap(([key, inner]) => fields(inner, `${path}.${key}`));

describe('a run saved by the live game', () => {
  it('had a charge in an arm, which this version knows nothing of', () => {
    const { weapon, build } = liveRun.state.player;
    expect(weapon.guns.rightArm.charge).toBe(45);
    expect(build.leftArm).toBe('charge-lance+piercing^quickdraw');
  });

  it('waits on the title, and is taken up with its mech, its room and its seed', () => {
    const { saves, world } = page();
    expect(saves.waiting()).toMatchObject({ seed: 11, sector: 1, place: 'Upper Yards' });
    expect(saves.waiting()!.build.leftArm).toBe('charge-lance^quickdraw');
    expect(saves.continueRun()).toBe(true);
    const { player, run, tick } = world();
    expect([run!.seed, run!.roomId, tick]).toEqual([11, 0, liveRun.state.tick]);
    expect(player.build).toMatchObject({
      ...{ leftArm: 'charge-lance^quickdraw', rightArm: 'pile-driver^counterweight' },
      back: 'capacitor-bank',
    });
    expect([player.x, player.y]).toEqual([liveRun.state.player.x, liveRun.state.player.y]);
  });

  it('has the arms and the counts of a run of today, so that it is saved and taken up as any other', () => {
    const { saves, world } = page();
    saves.continueRun();
    // A point of it may be none at the time, or have its two numbers.
    const shape = (made: World): string[] => [
      ...new Set(
        fields(takeSnapshot(made))
          .filter((path) => /^\.(player\.(weapon|gear|backs)|tally)\b/.test(path))
          .map((path) => path.replace(/\.(aimAt|steer)\.[xy]$/, '.$1')),
      ),
    ];
    const counted = (path: string): boolean => /^\.tally\.(fitsOf|couplingsOf|moments)/.test(path);
    const [mine, today] = [shape(world()), shape(makeRun(4).world)];
    expect(mine.filter((path) => !counted(path)).sort()).toEqual(
      today.filter((path) => !counted(path)).sort(),
    );
    expect(mine.filter((path) => /charge$/.test(path))).toEqual([]);
  });

  it('plays on: nothing goes off by itself, a press fires at once, and it is saved again', () => {
    const { saves, world, shelf, content } = page();
    saves.continueRun();
    const aimAt = { x: world().player.x + 200, y: world().player.y };
    for (let k = 0; k < 60; k++) step(world(), { ...NO_INPUT, aimAt });
    expect(world().tally.shots).toBe(liveRun.state.tally.shots);
    step(world(), { ...NO_INPUT, aimAt, fire: true });
    expect(world().tally.shots).toBe(liveRun.state.tally.shots + 2);
    for (let k = 0; k < 400; k++) {
      step(world(), { ...NO_INPUT, aimAt, moveY: k < 200 ? 1 : -1 });
      saves.step();
    }
    saves.flush();
    for (const value of Object.values(world().player.weapon.guns)) {
      expect(Number.isFinite(value.reload)).toBe(true);
    }
    const kept = SaveSchema.parse(JSON.parse(shelf.held['ironveil.save']!)).run;
    expect(kept).not.toBeNull();
    expect([fingerprint(textOf(content)), liveRun.content]).toContain(kept!.content);
  });

  it('is not taken for any other older run', () => {
    const shelf = memory({
      'ironveil.save': JSON.stringify({ run: { ...liveRun, content: 'aaaaaaaa' } }),
    });
    const store = new SaveStore(() => shelf);
    const game = { tuning: defaultTuning(), content: loadBuiltInContent() };
    expect(new Saves(store, game, () => undefined).waiting()).toBeNull();
  });
});
