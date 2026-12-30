import { describe, expect, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import { defaultTuning } from '../../src/config/tuning';
import { NO_INPUT } from '../../src/sim/player';
import { endRun, visit } from '../../src/sim/run';
import { createWorld, step } from '../../src/sim/world';
import { clockText, summaryModel } from '../../src/menu/summaryModel';

const make = (mode: 'run' | 'sandbox') =>
  createWorld({ seed: 9, tuning: defaultTuning(), content: loadBuiltInContent(), mode });

describe('the summary', () => {
  it('waits for the run to end, and never comes in the sandbox', () => {
    expect(summaryModel(make('run'))).toBeNull();
    expect(summaryModel(make('sandbox'))).toBeNull();
  });

  it('says how it ended, where, and on what seed', () => {
    const world = make('run');
    expect(visit(world, 1, 'boss')).toBe(true);
    world.run!.stats.steps = 60 * 125;
    endRun(world, world.run!, 'lost');
    const model = summaryModel(world)!;
    expect(model.won).toBe(false);
    expect(model.place).toBe('Sector 2 of 3, Middle Halls');
    expect(Object.fromEntries(model.rows)).toMatchObject({ Time: '2:05', Seed: '9' });
  });

  it('says so when the enemy bullets were slowed', () => {
    const world = make('run');
    endRun(world, world.run!, 'won');
    const labels = () => summaryModel(world)!.rows.map(([label]) => label);
    expect(labels()).not.toContain('Speed of enemy bullets');
    // For a while is enough, and changing them after the end says nothing of the run.
    world.tuning.enemies.bulletSpeed = 0.5;
    expect(labels()).not.toContain('Speed of enemy bullets');
    const slowed = make('run');
    for (const speed of [1, 0.7, 1]) {
      slowed.tuning.enemies.bulletSpeed = speed;
      step(slowed, NO_INPUT);
    }
    endRun(slowed, slowed.run!, 'won');
    expect(Object.fromEntries(summaryModel(slowed)!.rows)).toMatchObject({
      'Speed of enemy bullets': '70%',
    });
  });

  it('writes time as minutes and seconds', () => {
    expect(clockText(0)).toBe('0:00');
    expect(clockText(59)).toBe('0:00');
    expect(clockText(60 * 61)).toBe('1:01');
  });
});
