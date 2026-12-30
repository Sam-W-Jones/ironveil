import type { Tuning } from '../config/tuning';
import { HATCH } from './bayKits';
import { CRUMBS, MOTES } from './bayAir';
import type { LaunchBay } from './bayScene';
import type { Beats } from './timeline';

/** How far a clamp's rod draws back when it lets go, as a share of its length, and how far its arm lifts, in radians. */
const DRAW_BACK = 0.72;
const LIFT = 0.45;
/** The light the hatch lets up, and the cold light along its edge. */
const BELOW = 420;
const COLD = 170;
/** How bright a lamp's light is. */
const LAMP = 120;

/** The seconds a mote takes to rise through the shaft, and the height of the shaft. */
const RISE = 16;

/** A number from an integer, spread evenly from 0 to 1, so that dust has places that do not change. */
const spread = (i: number, salt: number): number => {
  const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * Puts the bay where `beats` says it is at `seconds` since the picture came up. `still` is
 * for one who asked for less motion: nothing flickers, sways or drifts, though what the beats
 * do is as it is.
 */
export function poseBay(
  bay: LaunchBay,
  beats: Beats,
  seconds: number,
  time: Tuning['launch'],
  still: boolean,
): void {
  const t = still ? 0 : seconds;
  const { holder, hookY, clamps, leaves, hung } = bay;
  holder.position.y = hookY - beats.drop;
  holder.rotation.z = still ? 0 : beats.swing;
  // The mech's own idle, so that it is not a statue: it breathes, and its feet hang still.
  bay.mech.pose(t);
  bay.chain.position.y = bay.chainTop + beats.hook * 2.6;
  clamps.forEach((clamp, i) => {
    const open = i === 0 ? beats.left : beats.right;
    const { arm, rod, pad, length, yaw, pitch } = clamp;
    arm.rotation.set(0, yaw, pitch + open * LIFT, 'YZX');
    const reach = length * (1 - open * DRAW_BACK) - 2.7;
    rod.scale.x = Math.max(0.05, reach);
    pad.position.x = 2.7 + reach;
  });
  const slide = (HATCH.halfWidth + 0.15) * beats.hatch;
  leaves[0].position.x = slide;
  leaves[1].position.x = -slide;
  bay.seam.glow = 1;
  bay.air.shaft.uniforms.uOpen.value = beats.hatch;
  bay.below.intensity = BELOW * beats.hatch;
  bay.cold.intensity = COLD * (1 - 0.35 * beats.hatch);
  // The lamps waver a little, each in its own time, and none when it is out.
  bay.lamps.forEach((lamp, i) => {
    const waver = still
      ? 0
      : Math.sin(t * (3.1 + i) + i * 2) * Math.sin(t * 7.3 + i) * time.lampFlicker;
    const level = lamp.out ? 0 : lamp.level * (1 - Math.abs(waver));
    lamp.lens.glow = level;
    lamp.light.intensity = LAMP * level;
  });
  // The second cradle, if there is one, swings on its chain.
  if (bay.second) bay.second.rotation.z = still ? 0.08 : 0.11 * Math.sin(t * 1.35 + bay.look.sway);
  dust(bay, beats, t, hung.top);
}

/** Moves the dust: motes that rise in the shaft once the hatch is open, and crumbs that fall as each clamp lets go. */
function dust(bay: LaunchBay, beats: Beats, t: number, top: number): void {
  const motes = bay.air.motes.geometry.attributes;
  for (let i = 0; i < MOTES; i++) {
    const a = spread(i, 1);
    const phase = (spread(i, 2) + t / (RISE / (0.6 + a))) % 1;
    const x = (spread(i, 3) - 0.5) * 2 * (HATCH.halfWidth - 0.5);
    const z = (spread(i, 4) - 0.5) * 2 * (HATCH.halfDepth - 0.5);
    motes.position.setXYZ(i, x + Math.sin(t * 0.5 + i) * 0.3, phase * RISE - 1, z);
    // Brightest at the foot of the shaft and gone at the top.
    const light = beats.hatch * (1 - phase) * (0.35 + 0.65 * spread(i, 5));
    motes.color.setXYZ(i, light * 0.85, light * 0.9, light);
  }
  motes.position.needsUpdate = true;
  motes.color.needsUpdate = true;
  const crumbs = bay.air.crumbs.geometry.attributes;
  for (let i = 0; i < CRUMBS; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const open = side === 1 ? beats.left : beats.right;
    // Grit shaken loose as a clamp opens: it falls while the clamp moves and is gone by the end.
    const x = side * (3.4 + (spread(i, 6) - 0.5) * 1.6);
    const z = (spread(i, 7) - 0.5) * 2.4;
    crumbs.position.setXYZ(i, x, top - 2.4 - open * 2.6 * (0.6 + spread(i, 8)), z);
    const light = Math.sin(open * Math.PI) * 0.5 * (0.4 + spread(i, 9));
    crumbs.color.setXYZ(i, light, light * 0.97, light * 0.9);
  }
  crumbs.position.needsUpdate = true;
  crumbs.color.needsUpdate = true;
}
