import { Group } from 'three';
import type { Studio } from '../bay/studio';
import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import type { StudioScreen } from '../game/pictures';
import { Mech, sameMech } from '../models/mech';
import { animateParts } from '../models/motion';
import type { Build } from '../sim/build';
import { wearOf } from '../stage/wear';

/** How far the camera looks down on the mech, in radians. */
const TILT = 0.05;
/** The part of the page the mech stands in, as shares of its width and height: clear of the list on the left. */
const PLACE = { x: 0.44, y: 0.06, width: 0.52, height: 0.86 };

/** The mech behind the title and the choice of a build, turning slowly in the refit bay's studio. */
export class TitleStage implements StudioScreen {
  readonly name = 'title';
  private readonly root = new Group();
  private mech: Mech | null = null;
  /** Whether it was built with shadows. */
  private shadow = false;
  private yaw = -0.5;
  private time = 0;

  constructor(
    private readonly content: Content,
    /** The build to show now. */
    private readonly build: () => Build,
    /** Whether nothing should move by itself: the system's reduced-motion setting. */
    private readonly still: () => boolean,
  ) {}

  draw(studio: Studio, width: number, height: number, tuning: Tuning, dt: number): void {
    const passed = this.still() ? 0 : dt;
    this.time += passed;
    this.yaw += ((tuning.menu.turnDeg * Math.PI) / 180) * passed;
    const mech = this.wear(studio.shadow);
    this.root.rotation.y = this.yaw;
    mech.pose(this.time);
    const { left, right, back } = mech.parts;
    for (const part of [left, right, back]) if (part) animateParts(part, this.time, passed, 1);
    studio.stand(this.root);
    const { x, y, width: w, height: h } = PLACE;
    const box = { x: x * width, y: y * height, width: w * width, height: h * height };
    studio.aim(box, width, height, TILT);
    studio.draw(tuning, dt);
  }

  private wear(shadow: boolean): Mech {
    const choice = wearOf(this.build(), this.content);
    const { mech } = this;
    if (mech && this.shadow === shadow && sameMech(mech.choice, choice)) return mech;
    mech?.dispose();
    this.shadow = shadow;
    this.mech = new Mech(choice, { shadow, decals: true });
    this.root.add(this.mech.rig.root);
    return this.mech;
  }

  /** Takes the model off the graphics card until it is next drawn. */
  clear(): void {
    this.mech?.dispose();
    this.mech = null;
  }
}
