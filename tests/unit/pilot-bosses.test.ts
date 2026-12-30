import { describe, expect, it } from 'vitest';
import { windupSteps } from '../../src/sim/windups';
import { facingAfter } from '../../src/sim/turning';
import { createHazards, emptyHazards } from '../balance/hazards';
import { buildHazards } from '../balance/hazardsBuild';
import { takeSeen } from '../balance/seen';
import { SKILLS } from '../balance/skills';
import { openRoom, play, put } from './foes';
import type { World } from '../../src/sim/world';

/** What the pilot makes of the second bosses' attacks: the numbers it plans its steps by must be the sim's own. */

/** The hazards the pilot would draw from what it sees now. */
function hazardsOf(world: World) {
  const hz = createHazards();
  emptyHazards(hz);
  const { player } = world;
  buildHazards(
    {
      arena: world.arena,
      seen: takeSeen(world, false),
      dd: 0,
      px: player.x,
      py: player.y,
      reach: 300,
      horizon: 60,
      pace: 1,
      skill: { ...SKILLS.good, reads: 1 },
    },
    hz,
  );
  return hz;
}

describe('the pilot, and the Drover', () => {
  it('knows when each charge of a chain comes, by the windup of its own', () => {
    const world = openRoom({ you: { x: 900, y: 450 } });
    const drover = put(world, 'drover', { x: 200, y: 450 });
    const [, second] =
      drover.def.attacks[0]!.kind === 'charge' ? [0, drover.def.attacks[0].again![0]!] : [];
    let checked = false;
    play(world, 600, () => {
      if (checked || drover.chain !== 1 || drover.windup === null || drover.windup < 3) return;
      checked = true;
      const seen = takeSeen(world, false).enemies.find((one) => one.id === drover.id)!;
      expect(seen.launchIn).toBe(windupSteps(second!) - drover.windup);
    });
    expect(checked).toBe(true);
  });

  it('plans for a lane that still follows it as a shot not yet fired, and for a locked one as a body', () => {
    const world = openRoom({ you: { x: 900, y: 450 } });
    const drover = put(world, 'drover', { x: 200, y: 450 });
    const at: Record<string, number> = {};
    play(world, 120, () => {
      if (drover.attack?.kind !== 'charge' || drover.charge || drover.chain > 0) return;
      const hz = hazardsOf(world);
      const key = hz.coming.length > 0 ? 'following' : hz.n > 0 ? 'locked' : 'none';
      at[key] = (at[key] ?? 0) + 1;
    });
    expect(at.following).toBeGreaterThan(10);
    expect(at.locked).toBeGreaterThan(10);
  });
});

describe('the pilot, and the Turnstile', () => {
  it('foresees each stream along where the boss will face, and not at the mech', () => {
    const world = openRoom({ you: { x: 300, y: 450 } });
    const boss = put(world, 'turnstile', { x: 600, y: 450 });
    let checked = false;
    play(world, 400, () => {
      if (checked || boss.attack?.kind !== 'fire' || boss.windup === null || boss.windup < 20)
        return;
      checked = true;
      const seen = takeSeen(world, false).enemies.find((one) => one.id === boss.id)!;
      expect(seen.due.length).toBeGreaterThan(0);
      const hz = hazardsOf(world);
      expect(hz.coming.length).toBeGreaterThan(0);
      const first = hz.coming[0]!;
      const steps = seen.due[0]!;
      const heading = Math.atan2(first.lockY - first.my, first.lockX - first.mx);
      expect(Math.cos(heading - facingAfter(boss, steps))).toBeCloseTo(1, 6);
      expect(first.locked).toBe(true);
    });
    expect(checked).toBe(true);
  });
});
