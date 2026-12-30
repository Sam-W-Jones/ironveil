import { describe, expect, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import { defaultTuning } from '../../src/config/tuning';
import { NO_INPUT } from '../../src/sim/player';
import { endRun, visit } from '../../src/sim/run';
import { createWorld, step } from '../../src/sim/world';
import { clockText, summaryModel } from '../../src/menu/summaryModel';
import type { HitCause } from '../../src/sim/runState';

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

  /** A run lost with the mech down, the last hit being `cause`. */
  const lostTo = (cause: HitCause | null, down = true) => {
    const world = make('run');
    world.run!.stats.lastHit = cause;
    if (down) world.player.armour.downFor = 0;
    endRun(world, world.run!, 'lost');
    return Object.fromEntries(summaryModel(world)!.rows);
  };

  it('says what destroyed you, and what it was', () => {
    expect(lostTo({ kind: 'body', enemyId: 'ram' })['Destroyed by']).toBe('a Ram, by touch');
    expect(lostTo({ kind: 'shell', enemyId: 'mortar' })['Destroyed by']).toBe("a Mortar's shell");
    expect(lostTo({ kind: 'bullet', enemyId: 'husk' })['Destroyed by']).toBe("a Husk's bullet");
    expect(lostTo({ kind: 'bullet', enemyId: 'gatekeeper' })['Destroyed by']).toBe(
      "the Gatekeeper's bullet",
    );
    expect(lostTo({ kind: 'heat', enemyId: null })['Destroyed by']).toBe(
      'the heat of your own core',
    );
  });

  it('leaves the row out when there is nothing to say, or you ended the run yourself', () => {
    expect(lostTo(null)).not.toHaveProperty('Destroyed by');
    expect(lostTo({ kind: 'body', enemyId: 'nothing-like-it' })).not.toHaveProperty('Destroyed by');
    // Ended from the pause menu, the mech still up: the last hit was not what ended it.
    expect(lostTo({ kind: 'body', enemyId: 'ram' }, false)).not.toHaveProperty('Destroyed by');
    const won = make('run');
    won.run!.stats.lastHit = { kind: 'body', enemyId: 'ram' };
    endRun(won, won.run!, 'won');
    expect(Object.fromEntries(summaryModel(won)!.rows)).not.toHaveProperty('Destroyed by');
  });

  it('counts the near misses', () => {
    const world = make('run');
    world.run!.stats.grazes = 23;
    endRun(world, world.run!, 'lost');
    expect(Object.fromEntries(summaryModel(world)!.rows)['Near misses']).toBe('23');
  });

  it('gives the damage taken as a plain number, since hits past the pips cost parts', () => {
    const world = make('run');
    world.run!.stats.damageTaken = 7;
    endRun(world, world.run!, 'lost');
    expect(Object.fromEntries(summaryModel(world)!.rows)['Damage taken']).toBe('7');
  });
});
