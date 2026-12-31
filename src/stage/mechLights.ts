import { Vector3 } from 'three';
import type { Mech } from '../models/mech';
import { slotKinds } from '../sim/build';
import { placeOutlet } from '../models/part';
import { heatShare, isOverheated } from '../sim/heat';
import { GEAR_SLOTS } from '../sim/slots';
import { closed } from './footwork';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';
import { depthOf } from './space';
import { hotLooks } from './tone';
import { MODEL_SLOT } from './wear';

const from = new Vector3();
const way = new Vector3();

/** What the mech is doing, for its lights. */
export interface Going {
  /** Where it is drawn, in the room. */
  readonly x: number;
  readonly y: number;
  /** How fast its feet move, in model units a second. */
  readonly speed: number;
  /** How far it moved in the last moment that moved it, in room pixels. */
  readonly stepX: number;
  readonly stepY: number;
  readonly dashing: boolean;
}

/**
 * Your mech's small warm lights. Each thruster glows a little at rest, more
 * as you walk and flares in a dash, with a flame behind it that grows the
 * same way. Each muzzle glows with the heat bar, and goes a dull red while
 * an overheat locks the arms. None is white, which is the hitbox's alone.
 */
export class MechLights {
  private readonly hot = hotLooks();
  private readonly glows = new Map<string, MarkLook>();
  /** How much of its power the thrusters show, from 0 to 1: it follows what the mech does, so a flare dies away. */
  private power = 0;

  /** The light of one colour and brightness, made once. */
  private glow(colour: string, strength: number): MarkLook {
    const key = `${colour} ${strength}`;
    let look = this.glows.get(key);
    if (!look) {
      look = { colour: markColour(colour, strength), alpha: 1, soft: 1, light: 1 };
      this.glows.set(key, look);
    }
    return look;
  }

  /** Draws the lights of a mech that is up. */
  draw(mech: Mech, moment: Moment, going: Going): void {
    this.thrusters(mech, moment, going);
    this.muzzles(mech, moment);
  }

  /** Glows, and flames from the back part's nozzles: long in a dash, small while it moves. */
  private thrusters(mech: Mech, moment: Moment, going: Going): void {
    const { tuning, marks, time, dt } = moment;
    const { flamePx } = tuning.sparks;
    const look = tuning.mechLights;
    const looks = this.hot(tuning);
    // A walk shows more the faster it goes, and a dash the most.
    const walking = Math.min(1, going.speed / 160);
    const wanted = going.dashing ? 1 : walking * 0.45;
    const rate = look.thrusterMs / 1000;
    this.power +=
      (wanted - this.power) * (wanted > this.power ? closed(dt, rate / 3) : closed(dt, rate));
    const { power } = this;
    const radius =
      power > 0.45
        ? look.thrusterWalkPx +
          (look.thrusterDashPx - look.thrusterWalkPx) * ((power - 0.45) / 0.55)
        : look.thrusterRestPx + (look.thrusterWalkPx - look.thrusterRestPx) * (power / 0.45);
    const glow = this.glow(tuning.sparks.hotColor, look.thrusterGlow * 2.2);
    const { build } = moment.world.player;
    const kinds = slotKinds(build, moment.world.content.parts);
    const backs = GEAR_SLOTS.filter((slot) => kinds[slot] === 'back').flatMap(
      (slot) => mech.partIn(MODEL_SLOT[slot]) ?? [],
    );
    const flicker = 0.85 + 0.15 * Math.sin(time * 90);
    // The flame behind: long in a dash, small while it walks, as it always was.
    const flame = going.dashing ? 1 : Math.min(0.3, going.speed / 160);
    for (const back of backs) back.skin.glow = Math.max(flame, back.skin.glow - dt * 5);
    for (const nozzle of backs.flatMap(({ nozzles }) => nozzles)) {
      placeOutlet(nozzle, from, way);
      marks.inAir(from, radius * (0.9 + 0.1 * flicker), glow);
      if (flame < 0.04) continue;
      const width = nozzle.size * tuning.stage.modelScale * 2.2;
      marks.jet(from, way, flamePx * flame * flicker, width, looks.flame, 0.9);
    }
    // Seen from near, as a scripted scene does, those would be lights with nothing round them.
    if (backs.length === 0 && mech.choice.body.under === 'quad' && !moment.staging) {
      // Four legs with no back part over them vent from their knees, and in a dash trail flames.
      // The glow itself grows no more for it: a round one that large could be taken for a bullet.
      const vent = Math.min(radius, look.thrusterWalkPx) * 0.8 * (0.9 + 0.1 * flicker);
      for (const shin of ['leftShin', 'rightShin'] as const) {
        mech.rig.nodes[shin].getWorldPosition(from);
        marks.inAir(from, vent, glow, 0.8);
        if (going.dashing) this.heel(moment, going, flamePx * flicker * 0.8);
      }
    }
    // Those in a pair of legs light the floor themselves: see thrusters.ts.
    if (going.dashing && mech.under)
      marks.light(going.x, going.y, look.thrusterPoolPx, looks.pool, 0.8);
  }

  /** The flame of a calf's vent in a dash, trailing the way the mech goes. */
  private heel({ marks, tuning, space }: Moment, going: Going, length: number): void {
    const speed = Math.hypot(going.stepX, going.stepY);
    if (speed < 0.1) return;
    way.set(-going.stepX / speed, 0.15, -depthOf(space, going.stepY) / speed).normalize();
    const width = tuning.stage.modelScale * 1.5;
    marks.jet(from, way, length, width, this.hot(tuning).flame, 0.9);
  }

  /** The glow at each gun's muzzle, by how full the heat bar is. */
  private muzzles(mech: Mech, { world, stats, tuning, marks, staging }: Moment): void {
    const look = tuning.mechLights;
    // From near they would be balls of light on its guns, for as long as a scene holds the heat.
    const seen = staging?.home ?? 1;
    if (seen <= 0) return;
    const { heat } = world.player.weapon;
    const locked = isOverheated(heat);
    const share = heatShare(heat, stats.heat);
    for (const slot of GEAR_SLOTS) {
      const muzzle = stats.guns[slot] && mech.partIn(MODEL_SLOT[slot])?.muzzles[0];
      if (!muzzle) continue;
      placeOutlet(muzzle, from, way);
      if (locked) {
        marks.inAir(
          from,
          look.muzzlePx * 0.8,
          this.glow(look.overheatColor, look.overheatGlow * 2.2),
          seen,
        );
      } else if (share > 0.005) {
        const grown = look.muzzleLeast + (1 - look.muzzleLeast) * share;
        marks.inAir(
          from,
          look.muzzlePx * grown,
          this.glow(tuning.sparks.hotColor, look.muzzleGlow * 2.2),
          grown * seen,
        );
      }
    }
  }
}
