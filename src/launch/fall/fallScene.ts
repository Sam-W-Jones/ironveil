import { Group, Vector3, type Camera } from 'three';
import type { Tuning } from '../../config/tuning';
import type { Mech } from '../../models/mech';
import { FALL_AT, type Act } from '../acting';
import type { Air } from '../air';
import type { Size } from '../rider';
import { isFall, type Cues, type ShotName } from '../timeline';
import type { Weather } from '../weather';
import { fallingAir, groundAir } from './air';
import { Burning } from './burn';
import { Clouds } from './clouds';
import { Ground } from './ground';
import { aboveAt, SLANT } from './path';

/** What the fall needs to know of a moment. */
export interface Falling {
  readonly shot: ShotName;
  readonly ms: number;
  readonly time: number;
  readonly cues: Cues;
  readonly act: Act;
  readonly size: Size;
  readonly tuning: Tuning;
}

/** What there is between the ship and the ground: the air that burns, the cloud, and the ground itself. The mech stays where it is, and all of it comes up past. */
export class FallScene {
  readonly root = new Group();
  private readonly clouds = new Clouds();
  private readonly burning = new Burning();
  private readonly ground: Ground;
  private readonly at = new Vector3(0, 0, FALL_AT);
  private readonly fire = new Vector3();

  constructor(side: 1 | -1) {
    this.ground = new Ground(side);
    this.root.add(this.clouds.root, this.burning.sheath, this.ground.root);
  }

  pose({ shot, ms, time, cues, act, size, tuning }: Falling, mech: Mech, camera: Camera): void {
    // From its first shot on: the highest wisps come up out of the distance before the next begins.
    const falling = isFall(shot);
    this.root.visible = falling;
    this.burning.light(mech, shot === 'air' ? act.heat : 0, tuning);
    if (!falling) return;
    this.clouds.pose(ms, cues, this.at, camera, tuning);
    this.burning.pose(act, size, time, tuning);
    const { root } = this.ground;
    root.visible = shot === 'under';
    if (!root.visible) return;
    const above = aboveAt(ms, cues);
    root.position.set(0, -above, FALL_AT + above * SLANT);
    this.fire.set(act.x, above + act.y - 3, -above * SLANT);
    this.ground.pose(
      camera,
      (ms - cues.clear) / 1000,
      { at: this.fire, strength: Math.max(0, act.thrust - 0.5) * 2400 },
      tuning,
    );
  }

  /** What flies in the air. */
  blow(air: Air, shot: ShotName, weather: Weather): void {
    if (shot === 'under')
      groundAir(air, weather, this.ground.root.position, this.ground.land.stacks);
    else fallingAir(air, weather);
  }

  dispose(): void {
    this.clouds.dispose();
    this.burning.dispose();
    this.ground.dispose();
    this.root.removeFromParent();
  }
}
