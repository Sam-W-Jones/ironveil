import { PointLight } from 'three';
import type { Tuning } from '../config/tuning';
import type { SectorLight } from '../data/schemas';
import { isPhantom, type BulletStore } from '../sim/bullets';
import { lookMaker } from './looks';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';
import { place } from './space';

/** How high the lamp hangs over the bullets' plane, and how much farther its light reaches than its pool. */
const LAMP_RISE = 70;
const LAMP_REACH = 1.6;
/** How strong the smaller pool round your feet is, next to the one ahead. */
export const NEAR_SHARE = 0.25;

/** The looks of the light that falls on the floor. */
const floorLights = lookMaker(
  ({ light, bullets }) =>
    [
      light.lampColor,
      light.lampFloor,
      light.shotAlpha,
      light.shotLight,
      bullets.playerColor,
      bullets.enemyColor,
    ].join(),
  ({ light, bullets }: Tuning) => {
    const shot = (colour: string): MarkLook => ({
      colour: markColour(colour, light.shotLight),
      alpha: light.shotAlpha,
      soft: 1,
    });
    const lamp: MarkLook = {
      colour: markColour(light.lampColor, light.lampFloor),
      alpha: 1,
      soft: 1,
    };
    return { lamp, yours: shot(bullets.playerColor), theirs: shot(bullets.enemyColor) };
  },
);

/** The light that moves about a room: the lamp you carry, and what every bullet throws on the floor under it. */
export class Glows {
  /** The lamp, for all that stands in the room. It is always there, since adding a light rebuilds every material. */
  readonly lamp = new PointLight(0xffffff, 0, 1, 0);

  /** Lights the floor under every real bullet. Drawn before all other marks on the floor, so it covers none of them. */
  shots({ world, tuning, marks, alpha, staging }: Moment): void {
    const { shotRadius } = tuning.light;
    const { theirs, yours } = floorLights(tuning);
    const under = (bullets: BulletStore, look: MarkLook): void => {
      const { count, x, y, prevX, prevY } = bullets;
      for (let i = 0; i < count; i++) {
        // A phantom throws no light.
        if (isPhantom(bullets, i)) continue;
        const px = prevX[i]! + (x[i]! - prevX[i]!) * alpha;
        const py = prevY[i]! + (y[i]! - prevY[i]!) * alpha;
        marks.onFloor(px, py, shotRadius, look);
      }
    };
    // Without the bullets themselves these would be spots with nothing over them.
    marks.faded(staging?.back ?? 1, () => {
      under(world.playerBullets, yours);
      under(world.enemyBullets, theirs);
    });
  }

  /** The lamp's light from (x, y), where your mech is drawn, toward where it aims. */
  carry(x: number, y: number, sector: SectorLight, { world, tuning, marks, space }: Moment): void {
    const { lampColor, lampLight, lampRadius, lampAhead } = tuning.light;
    const { lamp } = this;
    const { aim } = world.player;
    const farX = x + Math.cos(aim) * lampAhead;
    const farY = y + Math.sin(aim) * lampAhead;
    lamp.color.set(lampColor);
    lamp.intensity = lampLight * sector.lamp;
    lamp.distance = lampRadius * LAMP_REACH;
    place(lamp.position, space, (x + farX) / 2, (y + farY) / 2, space.plane + LAMP_RISE);
    if (sector.lamp <= 0) return;
    const look = floorLights(tuning).lamp;
    marks.light(x, y, lampRadius * 0.6, look, sector.lamp * NEAR_SHARE);
    marks.light(farX, farY, lampRadius, look, sector.lamp);
  }

  dispose(): void {
    this.lamp.removeFromParent();
    this.lamp.dispose();
  }
}
