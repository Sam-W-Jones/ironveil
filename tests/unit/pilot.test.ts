import { describe, expect, it } from 'vitest';
import { loadBuiltInContent } from '../../src/data/content';
import { spawnBullet } from '../../src/sim/bullets';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { step, type World } from '../../src/sim/world';
import { Pilot } from '../balance/pilot';
import { playJob } from '../balance/pilotRun';
import { SKILLS, type SkillId } from '../balance/skills';
import { inSight } from '../balance/runWalk';
import { openRoom, put } from './foes';

/** The pilot: that it plays the same twice, and that it does what a player would. */

/** A room where the mech can be hurt. */
function live(seed = 1): World {
  const world = openRoom({ seed, you: { x: 600, y: 450 } });
  world.invulnerable = false;
  return world;
}

/** Plays `steps` steps with a pilot of this skill and says how many hits came. */
function play(world: World, skill: SkillId, steps: number, still = false, seed = 7): number {
  const pilot = new Pilot(world, SKILLS[skill], seed);
  for (let i = 0; i < steps; i++) {
    const input: PlayerInput = still ? NO_INPUT : pilot.fightInput();
    step(world, input);
  }
  return world.tally.playerHits;
}

describe('the pilot', () => {
  it('plays the same twice, and a different seed differently', () => {
    const content = loadBuiltInContent();
    const job = { build: 'start', skill: 'practised', level: 0, straight: true, seed: 3 } as const;
    const a = playJob(content, job, 4);
    const b = playJob(content, job, 4);
    expect(b).toEqual(a);
    expect(a.steps).toBeGreaterThan(3000);
    expect(playJob(content, { ...job, seed: 4 }, 4)).not.toEqual(a);
  });

  it('steps out of the way of one aimed shot', () => {
    const shoot = (world: World): void => {
      // 300 px off, at 3 px a step: a hundred steps to come.
      spawnBullet(world.enemyBullets, 300, 450, 0, 180, 4);
    };
    const still = live();
    shoot(still);
    expect(play(still, 'practised', 200, true)).toBe(1);
    const moved = live();
    shoot(moved);
    expect(play(moved, 'practised', 200)).toBe(0);
  });

  it('steps out of the way of a charge', () => {
    for (const seed of [1, 2, 3]) {
      const world = live(seed);
      put(world, 'ram', { x: 1000, y: 450 }, { idle: 1e6 });
      play(world, 'practised', 900);
      expect(world.tally.charges).toBeGreaterThan(0);
      expect(world.tally.playerHits).toBe(0);
    }
  });

  it("steps out of a shell's circle", () => {
    for (const seed of [1, 2]) {
      const world = live(seed);
      put(world, 'mortar', { x: 1000, y: 450 });
      play(world, 'practised', 900);
      expect(world.tally.shellLandings).toBeGreaterThan(0);
      expect(world.tally.playerHits).toBe(0);
    }
  });

  it('dashes through a wall of bullets that has no gap', () => {
    const wall = (world: World): void => {
      for (let y = 30; y < 880; y += 7) spawnBullet(world.enemyBullets, 1000, y, Math.PI, 150, 4);
    };
    const good = live();
    wall(good);
    expect(play(good, 'good', 400)).toBe(0);
    expect(good.tally.dashes).toBeGreaterThan(0);
  });

  it('never walks into cover for good: it finds its way round to a line', () => {
    const world = openRoom({
      you: { x: 200, y: 450 },
      cover: [{ x: 500, y: 100, w: 40, h: 700 }],
    });
    const sentry = put(world, 'sentry', { x: 900, y: 450 });
    const pilot = new Pilot(world, SKILLS.practised, 1);
    let line = false;
    for (let i = 0; i < 1500 && world.enemies.includes(sentry); i++) {
      step(world, pilot.fightInput());
      line ||= inSight(world.arena, world.player, sentry, 8);
    }
    expect(line).toBe(true);
    expect(world.enemies.includes(sentry)).toBe(false);
  });

  it('is hurt less when good than when new, over the same fights', () => {
    const hurt = (skill: SkillId): number => {
      let hits = 0;
      for (const seed of [1, 2, 3, 4]) {
        const world = live(seed);
        put(world, 'paragon', { x: 900, y: 450 });
        hits += play(world, skill, 1800, false, seed);
      }
      return hits;
    };
    expect(hurt('good')).toBeLessThan(hurt('newcomer'));
  });
});
