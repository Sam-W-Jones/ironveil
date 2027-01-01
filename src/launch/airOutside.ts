import { Vector3 } from 'three';
import { flightAt, PASS_AT, type Act } from './acting';
import { LOOKS, type Air } from './air';
import { lateGo, settle, shock, smooth, span, spread } from './curve';
import { BARREL } from './railKits';
import { NEARS } from './timeline';
import type { Weather } from './weather';

/** What flies outside the ship: the blast at the muzzle, and the lines that slip past the mech. */

const a = new Vector3();
const b = new Vector3();
const c = new Vector3();
const way = new Vector3();
const came = { y: 0, z: 0 };
const goes = { y: 0, z: 0 };
const TAU = Math.PI * 2;

/** Outside the ship: the flash at the muzzle, what comes out with it, and the lines that slip past it. The flame it leaves is Flames' own. */
export function outsideAir(air: Air, { ms, cues, act, size, tuning }: Weather): void {
  const { vapour, sparks, blast, streaks } = tuning.launchWorld;
  const t = ms - cues.muzzle;
  // Spent before the camera turns: a glow that it carried across the picture would be one flicker more.
  const spent = smooth(span(ms, cues.muzzle + cues.beat * 0.12, cues.muzzle + cues.beat * 0.5));
  // Light gathers in the mouth just before.
  air.puff(
    0,
    0,
    14,
    20,
    LOOKS.coldGlow,
    0.32 * lateGo(span(ms, cues.shots.out.from, cues.muzzle), 2) * (1 - spent),
  );
  if (t < 0) return;
  const s = t / 1000;
  const flash = tuning.launchLight.flash * shock(ms, cues.muzzle, 460, 16) * (1 - spent);
  air.puff(0, 0, 26, 46 + s * 60, LOOKS.white, 0.85 * flash);
  air.puff(0, 0, 30, 130, LOOKS.coldGlow, 0.3 * flash);
  for (let i = 0; i < 64; i++) {
    const angle = spread(i, 71) * TAU;
    const wide = (0.12 + spread(i, 72) * 0.5) * settle(s / 2.6, 2) * 190;
    const out = settle(s / 3, 2) * (40 + spread(i, 73) * 330);
    const rim = i < 26 ? 1 : 0;
    air.puff(
      Math.cos(angle) * (wide + rim * settle(s / 1.5) * 60),
      Math.sin(angle) * (wide + rim * settle(s / 1.5) * 60),
      12 + out * (1 - rim * 0.85),
      9 + s * 34,
      i % 4 ? LOOKS.vapour : LOOKS.warmVapour,
      0.3 * Math.exp(-s * 1.7) * vapour,
    );
  }
  for (let i = 0; i < 110; i++) {
    const speed = 130 + spread(i, 74) * 420;
    const angle = spread(i, 75) * TAU;
    const wide = spread(i, 76) * 0.34;
    const fly = (at: number, out: Vector3): Vector3 =>
      out.set(
        Math.cos(angle) * wide * speed * at,
        Math.sin(angle) * wide * speed * at,
        14 + speed * at,
      );
    fly(Math.max(0, s - 0.03), a);
    fly(s, b);
    // As thin on the picture near the lens as far off.
    const thin = Math.min(0.34, air.off(b) * 0.0016);
    const seen = air.clear(b.x, b.y, b.z, 60);
    air.streak(a, b, thin, LOOKS.ember, Math.exp(-s * 2.6) * seen * sparks);
  }
  // A thin ring that goes outward is no flash, so one who switched those off sees the blow by it.
  shockRing(air, s, blast * shock(ms, cues.muzzle, 460, 16));
  const beats = t / cues.beat;
  speedLines(air, beats, act, size.top * 0.5, streaks);
  // Its fire, seen from far off; not from behind it, where the camera is by then.
  const far = Math.abs(act.z - PASS_AT) * (1 - span(beats, NEARS + 0.6, NEARS + 1));
  air.puff(
    act.x,
    act.y + 5.5,
    act.z - 6,
    2.4 + far * 0.022,
    LOOKS.spot,
    Math.min(0.8, Math.max(0, far - 50) / 110),
  );
}

/** Long faint lines that lie along its way and slip back past it. They are slow, and too faint to be a flicker however many go by. */
function speedLines(air: Air, beats: number, act: Act, middle: number, bright: number): void {
  const share =
    bright *
    0.4 *
    span(beats, NEARS * 0.5, NEARS * 0.85) *
    (1 - span(beats, NEARS + 1, NEARS + 1.5));
  if (share <= 0) return;
  flightAt(beats - 0.05, came);
  flightAt(beats + 0.05, goes);
  way.set(0, goes.y - came.y, goes.z - came.z).normalize();
  for (let i = 0; i < 80; i++) {
    const angle = spread(i, 91) * TAU;
    const out = 12 + spread(i, 92) * 40;
    const long = 12 + spread(i, 93) * 26;
    // Each comes in ahead of it and is gone behind it, with no jump at either end.
    const gone = (spread(i, 94) + beats * (0.3 + spread(i, 95) * 0.27)) % 1;
    const seen = Math.min(1, 6 * Math.min(gone, 1 - gone));
    c.set(act.x + Math.cos(angle) * out, act.y + middle + Math.sin(angle) * out, act.z);
    a.copy(c).addScaledVector(way, 60 - 150 * gone);
    b.copy(a).addScaledVector(way, -long);
    // As thin on the picture near the lens as far off, and gone before it is upon it.
    const thin = Math.min(0.5, air.off(a) * 0.003);
    air.streak(a, b, thin, LOOKS.streak, share * seen * air.clear(b.x, b.y, b.z, 34));
  }
}

/** The blow itself, going out from the muzzle: a thin ring that is wide before the eye has found it. */
function shockRing(air: Air, s: number, bright: number): void {
  const wide = BARREL.radius * 1.4 + settle(s / 0.5, 2.2) * 150;
  air.ring(c.set(0, BARREL.axis, 22 + s * 70), wide, LOOKS.rim, bright);
}
