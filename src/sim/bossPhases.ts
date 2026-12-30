import { dropAttack } from './attacks';
import { clearStore } from './bullets';
import { dueIn, restartPair } from './pair';
import { stepsIn } from './time';
import type { World } from './world';

/**
 * A boss's phases (plan, Phase 4). When its health is down to the next one,
 * everything the enemies have in the air vanishes, and it stands still and
 * unhurt for a moment. Then it moves and attacks as the new phase says, from
 * the first of its attacks. What it called in stays. A pair begins one
 * together.
 */
export function stepBossPhases({ enemies, enemyBullets, shells, tuning, tally }: World): void {
  let begun = false;
  for (const enemy of enemies) {
    if (!enemy.phaseDue) continue;
    begun = true;
    enemy.phaseDue = false;
    enemy.phase += 1;
    enemy.pause = Math.ceil(stepsIn(tuning.enemies.phasePauseMs));
    dropAttack(enemy);
    if (enemy.pair) restartPair(enemy.pair);
    // Its first attack comes as soon as the pause ends.
    dueIn(enemy, 0);
  }
  if (!begun) return;
  clearStore(enemyBullets);
  for (let i = shells.length - 1; i >= 0; i--) if (shells[i].side === 'enemy') shells.splice(i, 1);
  tally.bossPhases += 1;
}
