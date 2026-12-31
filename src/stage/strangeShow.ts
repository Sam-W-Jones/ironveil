import { Group } from 'three';
import { DoubleActors } from './doubleActors';
import { HandActors } from './handActors';
import type { MechActor } from './mechActor';
import type { Moment } from './moment';
import { StrangeBody } from './strangeBody';
import { strangeLooks } from './strangeLooks';
import { StrangeThings } from './strangeThings';

/** Everything the strange parts of Phase 12 show in a fight, but for the parts themselves, which the mech wears like any other. */
export class StrangeShow {
  readonly root = new Group();
  private readonly looks = strangeLooks();
  private readonly body = new StrangeBody();
  private readonly things = new StrangeThings();
  private readonly hands = new HandActors();
  private readonly doubles = new DoubleActors();

  constructor() {
    this.root.add(this.hands.root, this.doubles.root);
  }

  /** Draws it round the mech `actor` shows. */
  draw({ x, y, shown }: Pick<MechActor, 'x' | 'y' | 'shown'>, moment: Moment): void {
    const looks = this.looks(moment.tuning);
    this.things.draw(x, y, moment, looks);
    this.body.draw(x, y, moment, looks);
    this.hands.draw(shown, moment, looks);
    this.doubles.draw(shown?.choice ?? null, moment, looks);
  }

  dispose(): void {
    this.hands.dispose();
    this.doubles.dispose();
    this.root.removeFromParent();
  }
}
