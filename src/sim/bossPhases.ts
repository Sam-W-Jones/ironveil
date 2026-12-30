import { dropAttack } from './attacks';
import { clearStore } from './bullets';
import { attacksOf } from './enemy';
import { stepsIn } from './time';
import type { World } from './world';

/**
 * A boss's phases (plan, Phase 4). When its health is down to the next one,
 * everything the enemies have in the air vanishes, and it stands still and
 * unhurt for a moment. Then it moves and attacks as the new phase says, from
 * the first of its attacks. What it called in stays.
 */
export function stepBossPhases({ enemies, enemyBullets, shells, tuning, tally }: World): void {
  for (const enemy of enemies) {
    if (!enemy.phaseDue) continue;
    enemy.phaseDue = false;
    enemy.phase += 1;
    enemy.pause = Math.ceil(stepsIn(tuning.enemies.phasePauseMs));
    dropAttack(enemy);
    const attacks = attacksOf(enemy);
    enemy.next = 0;
    enemy.last = attacks.length - 1;
    // Its first attack comes as soon as the pause ends.
    enemy.idle = Math.ceil(stepsIn(attacks[enemy.last].cooldownMs));
    clearStore(enemyBullets);
    for (let i = shells.length - 1; i >= 0; i--)
      if (shells[i].side === 'enemy') shells.splice(i, 1);
    tally.bossPhases += 1;
  }
}
