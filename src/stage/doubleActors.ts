import { Group } from 'three';
import { Mech, sameMech, type MechChoice } from '../models/mech';
import { SIDES } from '../models/motion';
import { isDown } from '../sim/armour';
import { isInvulnerable } from '../sim/player';
import { SLOT_NAMES } from '../sim/build';
import { ArmShows } from './armShows';
import { flashStrength } from './effects';
import { SHADOW } from './fightMarks';
import { closed, Footwork } from './footwork';
import { ringOf } from './looks';
import { swingOf } from './mechShow';
import type { Moment } from './moment';
import { depthOf, place, yawOf } from './space';
import { yours, type StrangeLooks } from './strangeLooks';
import { MODEL_SLOT } from './wear';

/** One mech across the room: its model, its legs and what its arms show. */
class DoubleActor {
  readonly mech: Mech;
  private readonly feet = new Footwork(Math.PI);
  private readonly arms = new ArmShows();
  private lastX = Number.NaN;
  private lastY = Number.NaN;

  constructor(choice: MechChoice, mesh: Moment['mesh']) {
    this.mech = new Mech(choice, mesh);
  }

  draw(at: Moment['world']['player']['strange']['doubles'][number], moment: Moment): void {
    const { world, tuning, space, alpha, dt, time, stats } = moment;
    const { mech, feet, arms } = this;
    const { player } = world;
    const { walk } = tuning;
    const scale = tuning.stage.modelScale;
    const x = at.prevX + (at.x - at.prevX) * alpha;
    const y = at.prevY + (at.y - at.prevY) * alpha;
    const far = Math.hypot(x - this.lastX, y - this.lastY);
    // Also when it has never been drawn, since NaN is not under any limit.
    const [dx, dy] = far < 80 ? [x - this.lastX, y - this.lastY] : [0, 0];
    this.lastX = x;
    this.lastY = y;
    const { rig } = mech;
    const { motion } = rig;
    const legs = world.content.parts.get(player.build.legs);
    const hovers = legs?.slot === 'legs' && legs.model.gait === 'hover';
    feet.step(
      motion,
      dx / scale,
      depthOf(space, dy) / scale,
      yawOf(space, at.aim),
      dt,
      (direction) => rig.longestStride(direction),
      {
        cadence: walk.cadence,
        turnTime: walk.turnMs / 1000,
        lean: (walk.leanDeg * Math.PI) / 180,
        leanTime: walk.leanMs / 1000,
        hover: hovers ? walk.hover / scale : 0,
      },
    );
    arms.settle(dt, walk.kickMs);
    for (const side of SIDES) {
      const slot = side === 'left' ? 'leftArm' : 'rightArm';
      const arm = motion.arms[side];
      arm.kick = arms.kickOf(slot);
      arm.aim = mech.holds(side) ? 1 : 0;
      arm.guard += ((player.weapon.guns[slot].up ? 1 : 0) - arm.guard) * closed(dt, 0.05);
      arm.swing = swingOf(player.weapon.guns[slot].sweep.age, stats.guns[slot]?.sweep?.ms);
    }
    rig.root.scale.setScalar(scale);
    rig.root.rotation.y = feet.yaw;
    place(rig.root.position, space, x, y, 0);
    mech.pose(time, dt, { x: x / scale, z: depthOf(space, y) / scale, yaw: feet.yaw });
    arms.draw(mech, moment, x, y);
    this.paint(moment);
  }

  /** As your own skins, with a tint of their own. */
  private paint({ world, tuning, stats }: Moment): void {
    const { player } = world;
    const flash = flashStrength(player.armour.sinceHit, tuning.mech.hitFlashMs);
    const faded = isInvulnerable(player, stats) ? tuning.mech.invulnerableAlpha : 1;
    for (const slot of SLOT_NAMES) {
      const skin = this.mech.skinOf(MODEL_SLOT[slot]);
      if (!skin) continue;
      const empty = player.build[slot] === null;
      skin.offline = player.armour.offline[slot] || empty ? 1 : 0;
      skin.veil = 1;
      skin.flash = flash * 0.85;
      skin.setFlashColour(tuning.mech.hitColor, 1.6);
      skin.opacity = faded;
      skin.setTint(yours(tuning, tuning.strangeLook.doubleTint));
    }
  }
}

/** The mechs across the room from you, one for each part that makes one. */
export class DoubleActors {
  readonly root = new Group();
  private actors: DoubleActor[] = [];
  private choice: MechChoice | null = null;
  private shadow: unknown = null;

  /** Draws them as the mech you wear, which is shown as `choice`. */
  draw(choice: MechChoice | null, moment: Moment, { edge, light }: StrangeLooks): void {
    const { world, mesh, marks, tuning, stats, alpha } = moment;
    const { doubles } = world.player.strange;
    const down = isDown(world.player.armour);
    const wanted = choice && !down ? doubles.length : 0;
    const same = choice && this.choice && sameMech(this.choice, choice);
    if (this.actors.length !== wanted || !same || this.shadow !== mesh.shadow) {
      for (const { mech } of this.actors) mech.dispose();
      this.actors = [];
      this.choice = choice;
      this.shadow = mesh.shadow;
      for (let k = 0; k < wanted && choice; k++) {
        const actor = new DoubleActor(choice, mesh);
        this.actors.push(actor);
        this.root.add(actor.mech.rig.root);
      }
    }
    this.actors.forEach((actor, k) => {
      const at = doubles[k];
      actor.draw(at, moment);
      const x = at.prevX + (at.x - at.prevX) * alpha;
      const y = at.prevY + (at.y - at.prevY) * alpha;
      marks.onFloor(x, y, 5.2 * tuning.stage.modelScale, SHADOW);
      // Yours, at a glance; and in the middle of it the spot that can be hit, as on you.
      marks.light(x, y, 58, light, 0.8);
      marks.onFloor(x, y, 25, ringOf(edge, 2, 25), 0.7);
      const { hitboxRadius } = stats.player;
      marks.onPlane(x, y, hitboxRadius + 2, ringOf(edge, 2, hitboxRadius + 2), 1);
    });
  }

  dispose(): void {
    for (const { mech } of this.actors) mech.dispose();
    this.root.removeFromParent();
  }
}
