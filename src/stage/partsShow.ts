import { Group } from 'three';
import { ArmMarks } from './armMarks';
import { DashMarks } from './dashMarks';
import { DroneActors } from './droneActors';
import { FamilyMarks } from './familyMarks';
import { FieldMarks } from './fieldMarks';
import { FrameMarks } from './frameMarks';
import { GearFlares } from './gearFlares';
import { GearMarks } from './gearMarks';
import { GuardMarks } from './guardMarks';
import type { MechActor } from './mechActor';
import { MeleeActors } from './meleeActors';
import { MeleeMarks } from './meleeMarks';
import type { Moment } from './moment';
import { StrangeShow } from './strangeShow';

/** What of the mech all this needs: where it is shown, and the model whose arms it hangs from. */
export type Shown = Pick<MechActor, 'x' | 'y' | 'height' | 'shown'>;

/**
 * Everything your parts show in a fight beside the mech itself: what they lay
 * on the floor and in the air, and what they have thrown or sent out. Each kind
 * is in a file of its own.
 */
export class PartsShow {
  readonly root = new Group();
  private readonly dash = new DashMarks();
  private readonly frame = new FrameMarks();
  private readonly gear = new GearMarks();
  private readonly arms = new ArmMarks();
  private readonly drones = new DroneActors();
  private readonly melee = new MeleeActors();
  private readonly blows = new MeleeMarks();
  private readonly guard = new GuardMarks();
  readonly strange = new StrangeShow();
  private readonly family = new FamilyMarks();
  private readonly field = new FieldMarks();
  private readonly flares = new GearFlares();

  constructor() {
    this.root.add(this.drones.root, this.melee.root, this.strange.root);
  }

  /** Draws it all, once the mech has been drawn. */
  draw(mech: Shown, moment: Moment): void {
    // A scripted scene holds all of it as it was, and your mech may be elsewhere: it would hang there.
    const back = moment.staging?.back ?? 1;
    this.root.visible = back > 0;
    moment.marks.faded(back, () => this.all(mech, moment));
  }

  private all(mech: Shown, moment: Moment): void {
    const { x, y, height, shown } = mech;
    this.dash.draw(moment);
    this.frame.draw(moment);
    this.gear.draw(x, y, moment);
    this.arms.draw(moment, x, y);
    this.drones.draw(moment);
    this.melee.draw(shown, moment);
    this.blows.draw(x, y, moment);
    this.guard.draw(x, y, height, moment);
    this.strange.draw(mech, moment);
    this.family.draw(shown, x, y, moment);
    this.field.draw(x, y, moment);
    this.flares.draw(x, y, moment);
  }

  dispose(): void {
    this.drones.dispose();
    this.melee.dispose();
    this.strange.dispose();
    this.root.removeFromParent();
  }
}
