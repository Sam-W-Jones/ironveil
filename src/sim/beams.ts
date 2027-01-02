import type { MechStats } from './build';
import { noteEnd } from './bullets';
import { hurtCrate } from './crates';
import { isTarget, type Enemy } from './enemy';
import { harm, stopsFrom } from './enemyHits';
import { noteStruck } from './impacts';
import type { Beam } from './gear';
import type { Bearing } from './mounts';
import { hurtId } from './pair';
import { clearRun } from './sight';
import { noteHit } from './struck';
import type { World } from './world';

/**
 * Your beams, of a bank and of a gun that fires them. Each goes where the mech
 * that holds it goes, turns a little way with it, stops at walls and cover, and
 * hurts each enemy it meets once. Once it is over, its trace stays where it was
 * last, and does nothing.
 */

/** Runs every beam for one step. Returns the hits. */
export function stepBeams(world: World, stats: MechStats): number {
  const { player, field, tuning } = world;
  const most = (tuning.arms.beamTurnDeg * Math.PI) / 180;
  let hits = 0;
  let kept = 0;
  for (const beam of field.beams) {
    if (beam.age > 0 && beam.age < beam.steps) beam.angle += beam.turn;
    beam.age += 1;
    const from = beam.who === 0 ? player : player.strange.doubles[beam.who - 1];
    if (!from || beam.age > beam.steps + beam.fade) continue;
    field.beams[kept] = beam;
    kept += 1;
    if (beam.age > beam.steps) continue;
    hold(beam, from, most);
    hits += reach(world, stats, beam);
  }
  field.beams.length = kept;
  return hits;
}

/** Works out how far a beam goes in this step, and strikes what it meets there. Returns the hits. */
function reach(world: World, stats: MechStats, beam: Beam): number {
  const begins = beam.age === 1;
  const clear = clearRun(beam, beam.angle, 1, beam.range, world.arena);
  // One that bursts has ended where it first struck, and strikes no more.
  if (beam.burst && !begins) {
    beam.length = Math.min(clear, beam.length);
    return 0;
  }
  beam.length = clear;
  const reached = met(world, beam);
  const ends = beam.burst !== null && reached.length > 0;
  let hits = 0;
  if (ends) beam.length = Math.min(clear, reached[0].at);
  for (const { enemy, at } of ends ? reached.slice(0, 1) : reached) {
    hits += strike(world, stats, beam, enemy, at);
  }
  if (beam.burst) burstAt(world, beam);
  // What it stops at is hurt once, or a little in each step of one that turns.
  if (ends || (!begins && beam.turn === 0)) return hits;
  const [cos, sin] = [Math.cos(beam.angle), Math.sin(beam.angle)];
  if (begins && beam.thin && clear < beam.range) {
    noteStruck(world, 'player', beam.x + cos * clear, beam.y + sin * clear, beam.angle);
  }
  const far = clear + 6;
  const share = beam.turn === 0 ? 1 : 1 / beam.steps;
  hurtCrate(world, beam.x + cos * far, beam.y + sin * far, 6, beam.damage * share);
  return hits;
}

/** Has a beam start where its mech holds it now, and point as it does: but turned no farther than `most` from how it was fired. */
function hold(beam: Beam, { x, y, aim }: Bearing, most: number): void {
  if (!beam.hold) return;
  const { ahead, aside, toe, aim: fired } = beam.hold;
  const off = Math.atan2(Math.sin(aim - fired), Math.cos(aim - fired));
  const faces = fired + Math.max(-most, Math.min(most, off));
  const [cos, sin] = [Math.cos(faces), Math.sin(faces)];
  beam.x = x + ahead * cos - aside * sin;
  beam.y = y + ahead * sin + aside * cos;
  if (toe !== null) beam.angle = faces + toe;
}

/** What a beam lies across, the nearest first, and how far along it each begins. */
function met({ enemies, tuning }: World, beam: Beam): { enemy: Enemy; at: number }[] {
  const [cos, sin] = [Math.cos(beam.angle), Math.sin(beam.angle)];
  const found: { enemy: Enemy; at: number }[] = [];
  for (const enemy of enemies) {
    if (!isTarget(enemy, tuning.enemies)) continue;
    const { x, y, def } = enemy;
    const along = (x - beam.x) * cos + (y - beam.y) * sin;
    const off = Math.abs((y - beam.y) * cos - (x - beam.x) * sin);
    const wide = beam.halfWidth + def.radius;
    if (along < 0 || along > beam.length + def.radius || off >= wide) continue;
    found.push({ enemy, at: Math.max(0, along - Math.sqrt(wide * wide - off * off)) });
  }
  return found.sort((a, b) => a.at - b.at || a.enemy.id - b.enemy.id);
}

/** One enemy in a beam: it is hurt once, unless a plate of its own is between them. Returns the hits. */
function strike(world: World, stats: MechStats, beam: Beam, enemy: Enemy, at: number): number {
  if (beam.struck.includes(hurtId(enemy))) return 0;
  beam.struck.push(hurtId(enemy));
  // At its own place along the beam, whatever part of it the beam met first.
  const far = Math.min(beam.length, at + enemy.def.radius * 0.5);
  beam.marks.push({
    x: beam.x + Math.cos(beam.angle) * far,
    y: beam.y + Math.sin(beam.angle) * far,
    age: beam.age,
  });
  if (stopsFrom(enemy, beam)) {
    enemy.sincePlateHit = 0;
    world.tally.plateHits += 1;
    return 0;
  }
  const damage = beam.damage * (beam.struck.length > 1 ? beam.behind : 1);
  harm(enemy, damage, false, world.enemies);
  noteHit(world, stats, enemy, beam.slot, damage);
  return 1;
}

/** It bursts where it ends, as a bullet does: in the next step, and as its arm's. */
function burstAt({ playerBullets }: World, beam: Beam): void {
  const { burst, angle, length, slot } = beam;
  if (!burst) return;
  // A little short of what stopped it, so that what bursts from it is not inside that.
  const far = Math.max(0, length - 4);
  const [x, y] = [beam.x + Math.cos(angle) * far, beam.y + Math.sin(angle) * far];
  noteEnd(playerBullets, { x, y, heading: angle, burst: burst.id, maker: slot, hard: burst.hard });
}
