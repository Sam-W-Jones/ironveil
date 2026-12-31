import type { MechStats } from './build';
import { hurtCrate } from './crates';
import { isTarget } from './enemy';
import { harm, stopsFrom } from './enemyHits';
import { BEAM_REACH } from './bank';
import { hurtId } from './pair';
import { clearRun } from './sight';
import { noteHit } from './struck';
import type { World } from './world';

/** Wide beams: each starts at the mech it is of and moves with it, stops at walls and cover, and hurts each enemy it meets once. */

/** Runs every beam for one step. Returns the hits. */
export function stepBeams(world: World, stats: MechStats): number {
  const { player, field, enemies, arena, tuning } = world;
  let hits = 0;
  let kept = 0;
  for (const beam of field.beams) {
    if (beam.age > 0) beam.angle += beam.turn;
    beam.age += 1;
    const from = beam.who === 0 ? player : player.strange.doubles[beam.who - 1];
    if (!from || beam.age > beam.steps) continue;
    field.beams[kept] = beam;
    kept += 1;
    beam.x = from.x;
    beam.y = from.y;
    beam.length = clearRun(beam, beam.angle, 1, BEAM_REACH, arena);
    const cos = Math.cos(beam.angle);
    const sin = Math.sin(beam.angle);
    for (const enemy of enemies) {
      const { x, y, def } = enemy;
      if (!isTarget(enemy, tuning.enemies) || beam.struck.includes(hurtId(enemy))) continue;
      const along = (x - beam.x) * cos + (y - beam.y) * sin;
      const off = Math.abs((y - beam.y) * cos - (x - beam.x) * sin);
      if (along < 0 || along > beam.length + def.radius) continue;
      if (off >= beam.halfWidth + def.radius) continue;
      beam.struck.push(hurtId(enemy));
      if (stopsFrom(enemy, beam)) {
        enemy.sincePlateHit = 0;
        continue;
      }
      harm(enemy, beam.damage, false, enemies);
      noteHit(world, stats, enemy, beam.slot, beam.damage);
      hits += 1;
    }
    // What it stops at is hurt once, or a little in each step of one that turns.
    if (beam.age > 1 && beam.turn === 0) continue;
    const reach = beam.length + 6;
    const share = beam.turn === 0 ? 1 : 1 / beam.steps;
    hurtCrate(world, beam.x + cos * reach, beam.y + sin * reach, 6, beam.damage * share);
  }
  field.beams.length = kept;
  return hits;
}
