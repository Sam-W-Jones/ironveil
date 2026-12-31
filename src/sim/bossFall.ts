import type { MechStats } from './build';
import { isDown } from './armour';
import type { Enemy } from './enemy';
import { plainId } from './madeParts';
import { layDown, lootOf, pays, pickFrom } from './loot';
import { clearStore } from './bullets';
import { buildBulletGrid } from './grid';
import type { Run } from './runState';
import { stepsIn } from './time';
import type { World } from './world';

/**
 * A boss's fall (plan, Phase 7): from the step it is destroyed until
 * run.bossFallMs has passed, the fight stays unwon. Its parts, the open doors
 * and the lift come when it ends. The kill itself counts at once.
 */

/**
 * Starts the fall of a boss that has just died. Call clearEnemyFire once the
 * step's deaths are all dealt with. A boss that fell before it and has not
 * finished leaves its parts now, so that none is lost.
 */
export function beginFall(world: World, run: Run, boss: Enemy, stats: MechStats): void {
  endFall(world, run, stats);
  const { x, y, facing, def } = boss;
  run.fall = { enemyId: def.id, x, y, facing, age: 0 };
  world.tally.bossFalls += 1;
}

/** Ages the fall by one step, at the start of it: 0 stays for the step it began in. */
export function ageFall(run: Run): void {
  if (run.fall) run.fall.age += 1;
}

/**
 * Whether the fall is over. A mech that is down when the boss dies has no
 * fall to watch: the run is lost in a moment, so the fight is settled as it
 * would be with no fall, and the room is not left locked.
 */
export function isFallOver(world: World, run: Run): boolean {
  const { fall } = run;
  if (!fall) return true;
  return isDown(world.player.armour) || fall.age >= stepsIn(world.tuning.run.bossFallMs);
}

/** The fall ends: its parts drop where it stood, and the fall is gone. The fight is won by the step after, as ever. */
export function endFall(world: World, run: Run, stats: MechStats): void {
  const { fall } = run;
  if (!fall) return;
  const def = world.content.enemies.get(fall.enemyId);
  if (def) dropBossParts(world, run, { x: fall.x, y: fall.y, def }, stats);
  run.fall = null;
}

/** Every bullet and shell of the enemies' vanishes. What is yours carries on. */
export function clearEnemyFire(world: World): void {
  clearStore(world.enemyBullets);
  const { shells } = world;
  let kept = 0;
  for (const shell of shells) if (shell.side === 'player') shells[kept++] = shell;
  shells.length = kept;
  buildBulletGrid(world.enemyGrid, world.enemyBullets);
}

/**
 * Drops a boss's parts, all different plain parts, round the edge of where it
 * stood, or beside that where it touched cover or a wall. The first is of the
 * tier loot.json promises.
 */
export function dropBossParts(
  world: World,
  run: Run,
  boss: Pick<Enemy, 'x' | 'y' | 'def'>,
  { luck }: MechStats,
): void {
  const { tuning } = world;
  const { boss: odds } = lootOf(world, run);
  const parts: string[] = [];
  for (let i = 0; i < tuning.run.bossDrops; i++) {
    if (!pays(odds, luck, run.loot)) continue;
    const id = pickFrom(world, run, 'boss', luck, {
      suits: (part) => !parts.some((id) => plainId(world.content.parts.get(id)!) === part.id),
      tier: parts.length === 0 ? odds.first : undefined,
    });
    if (id !== null) parts.push(id);
  }
  // A pixel less than its ring, so that one pushed just clear of a block counts as clear.
  const clear = tuning.salvage.ringRadius - 1;
  parts.forEach((partId, i) => {
    const angle = (2 * Math.PI * i) / parts.length;
    const at = {
      x: boss.x + Math.cos(angle) * boss.def.radius,
      y: boss.y + Math.sin(angle) * boss.def.radius,
    };
    layDown(world, partId, at, clear);
  });
}
