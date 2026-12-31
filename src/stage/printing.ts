import { isActive, warmupMsOf, type Enemy } from '../sim/enemies';
import { stepsIn } from '../sim/time';
import { warningRadius } from './effects';
import type { EnemyBody } from './enemyBody';
import { lookMaker, ringOf } from './looks';
import { markColour } from './marks';
import type { Moment } from './moment';
import type { StagedEnemy } from './staging';

/**
 * How a new enemy comes to be there: printed from the ground up while it warms
 * up, inside a ring on the floor that closes onto it.
 */
export class Printing {
  /** Those a scripted scene has brought in: they stand there whole while they warm up. */
  private readonly brought = new WeakSet<Enemy>();
  private readonly ring = lookMaker(
    ({ husk }) => husk.warningColor,
    ({ husk }) => ({ colour: markColour(husk.warningColor, 1.3), alpha: 0.9, light: 0.4 }),
  );

  /** Shows as much of a body as there is, at `unit` pixels for one of its model's. Returns the radius of its ring, or null once it has none. */
  show(
    enemy: Enemy,
    body: EnemyBody,
    unit: number,
    staged: StagedEnemy | null,
    { tuning, marks }: Moment,
  ): number | null {
    const { husk: look, enemies: settings } = tuning;
    // What has nothing of it there yet has no glowing edge either.
    body.root.visible = staged?.shown !== 0;
    if (staged) this.brought.add(enemy);
    const active = isActive(enemy, settings);
    // Whole at the moment it starts to act.
    const warm = enemy.age / Math.max(1, stepsIn(warmupMsOf(enemy, settings)));
    const there = staged?.shown ?? (active || this.brought.has(enemy) ? 1 : warm);
    for (const skin of body.skins) {
      if (there >= 1) skin.uncut();
      else skin.cut(there * body.tall * unit, 'below');
    }
    body.castShadow(there >= 1);
    if (staged || active) return null;
    const { radius } = enemy.def;
    const ring = warningRadius(enemy.age, warmupMsOf(enemy, settings), radius, look.warningScale);
    const width = ringOf(this.ring(tuning), look.warningWidth, ring);
    marks.onFloor(enemy.x, enemy.y, ring, width);
    return ring;
  }
}
