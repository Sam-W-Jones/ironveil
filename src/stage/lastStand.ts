import type { EnemyDef } from '../data/schemas';
import type { Fallen } from './bossFall';
import { lightBody, paintBody } from './enemyBody';
import { SHADOW } from './fightMarks';
import type { Moment } from './moment';
import { yawOf } from './space';
import { stagedStanding, standingAt, stanceOf } from './stances';
import type { StagedEnemy } from './staging';

/**
 * A boss that has been destroyed and has one last thing to do before it comes
 * apart, which a scripted scene gives it (plan, Phase 11). It is no longer in
 * the world, so its body is all there is of it.
 */

/** How it holds its arms: as it did when it was destroyed, or as in the last of its phases. */
const armsOf = ({ enemy }: Fallen, def: EnemyDef): number =>
  enemy ? stanceOf(enemy) : def.phases.length;

/** Stands its body whole, where the scene has it. */
export function standLast(
  fallen: Fallen,
  def: EnemyDef,
  staged: StagedEnemy,
  moment: Moment,
): void {
  const { body, unit } = fallen;
  const { x, y } = staged;
  const { time, dt, tuning, marks } = moment;
  const usual = {
    ...standingAt(x, y, staged.yaw, unit, moment),
    stance: armsOf(fallen, def),
  };
  body.pose(stagedStanding(usual, staged), time, dt, tuning.walk);
  // The root's place is in model units, so its scale has to reach the place too.
  body.root.scale.setScalar(unit);
  body.root.position.multiplyScalar(unit);
  body.lift(staged, unit);
  paintBody(body, def, def.phases.length, time, 0, staged.lights);
  lightBody(body, staged, unit);
  // It may have been struck in its last moment, or destroyed before all of it was there.
  for (const skin of body.skins) {
    skin.glow = staged.glow;
    skin.flash = skin.struck = 0;
    skin.uncut();
  }
  body.root.visible = true;
  body.castShadow(moment.mesh.shadow !== false);
  marks.onFloor(x, y, def.radius * 1.9, SHADOW);
}

/** Stands it where it was destroyed again, for a scene that was cut short. */
export function standBack(fallen: Fallen, def: EnemyDef, moment: Moment): void {
  const { body, unit, enemy, x, y } = fallen;
  const yaw = yawOf(moment.space, enemy?.facing ?? 0);
  body.land({ ...standingAt(x, y, yaw, unit, moment), stance: armsOf(fallen, def) });
  lightBody(body, null, unit);
}

/** Puts a body that has been in pieces back as it was painted. */
export function repaint({ body, unit }: Fallen): void {
  lightBody(body, null, unit);
  for (const skin of body.skins) {
    skin.seams = skin.offline = 0;
    skin.lights = 1;
  }
}
