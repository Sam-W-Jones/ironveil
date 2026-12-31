import { Quaternion, Vector3 } from 'three';
import type { Mech } from '../../models/mech';
import { placeOutlet } from '../../models/part';
import type { MarkLook } from '../marks';
import type { Moment } from '../moment';
import { drawThreads, THREAD_RISE, threadLook } from '../thrusters';

const from = new Vector3();
const way = new Vector3();
const DOWN = new Vector3(0, -1, 0);
const turned = new Quaternion();

/** How long the flames of the calves and the hips are, against those of the soles, and how wide any is for its nozzle. */
const HIGHER = 0.6;
const WIDE = 2.7;

/**
 * What a mech comes down on in a scripted scene, at `power`: its back part's
 * nozzles and the thrusters of its own legs, with far more in them than in a
 * fight. Legs that have none get a flame under each foot or track, and those
 * that burn nothing in a fight burn nothing here. Returns how much light that
 * throws, as a share of `power`.
 */
export function drawLandingJets(
  mech: Mech,
  power: number,
  /** Pixels to one model unit. */
  unit: number,
  { flame, core }: Readonly<Record<'flame' | 'core', MarkLook>>,
  moment: Moment,
): number {
  const { marks, tuning } = moment;
  const { sceneFire } = tuning;
  const full = sceneFire.length * unit * power;
  for (const { nozzles, skin } of mech.packs) {
    for (const nozzle of nozzles) {
      placeOutlet(nozzle, from, way);
      marks.jet(from, way, full * 0.7, nozzle.size * unit * 2.6, flame, 0.9);
      marks.inAir(from, nozzle.size * unit * 2.2, flame, power);
    }
    skin.glow = Math.max(skin.glow, power);
  }
  const { jets, jetKind } = mech.rig;
  if (mech.under) {
    for (const foot of mech.feet) {
      foot.getWorldPosition(from);
      // Out from under the heel, and never far into the floor.
      way.copy(DOWN).applyQuaternion(foot.getWorldQuaternion(turned)).lerp(DOWN, 0.6).normalize();
      const long = Math.min(full, from.y + unit);
      marks.jet(from, way, long, sceneFire.width * unit * (0.7 + 0.3 * power), flame, 0.85);
      marks.jet(from, way, long * 0.55, sceneFire.width * unit * 0.4, core, 0.9 * power);
    }
    return 1;
  }
  if (jetKind === 'slip') {
    const look = threadLook(tuning);
    mech.feet.forEach((foot, i) => {
      foot.getWorldPosition(from);
      const to = Math.max(from.y, THREAD_RISE);
      const span = Math.min(to, Math.max(THREAD_RISE, full));
      drawThreads(i, from.x, from.z, power, moment, look, to, span);
    });
    return 0;
  }
  for (const jet of jets) {
    placeOutlet(jet, from, way);
    way.lerp(DOWN, 0.5).normalize();
    const sole = jet.piece.endsWith('Foot');
    const long = Math.min(full * (sole ? 1 : HIGHER), from.y + unit);
    const wide = jet.size * unit * WIDE * (0.7 + 0.3 * power);
    marks.jet(from, way, long, wide, flame, 0.85);
    marks.jet(from, way, long * 0.55, wide * 0.4, core, 0.9 * power);
  }
  return 1;
}
