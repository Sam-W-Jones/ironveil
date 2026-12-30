import { Vector3 } from 'three';
import { PASS_AT, POSE_AT } from './acting';
import { LOOKS, type Air } from './air';
import { lateGo, settle, shock, span, spread } from './curve';
import type { Weather } from './weather';

/** What flies outside the ship: the blast at the muzzle, the line the mech leaves, and the grains round the pose. */

const a = new Vector3();
const b = new Vector3();
const c = new Vector3();
const d = new Vector3();
const TAU = Math.PI * 2;

/** Outside the ship: the flash at the muzzle, what comes out with it, and the line it leaves. */
export function outsideAir(air: Air, { ms, time, cues, act, tuning }: Weather): void {
  const { vapour, sparks } = tuning.launchWorld;
  const t = ms - cues.muzzle;
  // Light gathers in the mouth just before.
  air.puff(
    0,
    0,
    14,
    20,
    LOOKS.coldGlow,
    0.32 * lateGo(span(ms, cues.shots.out.from, cues.muzzle), 2),
  );
  if (t < 0) return;
  const s = t / 1000;
  const flash = tuning.launchLight.flash * shock(ms, cues.muzzle, 460, 16);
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
  // Its own line of light, from the muzzle to its back.
  a.set(0, 2, Math.max(10, act.z - 700));
  b.set(act.x, act.y + 5, act.z - 6);
  trail(air, a, b, 0.7 * lateGo(span(t, 0, cues.beat), 2));
  const far = Math.abs(act.z - PASS_AT);
  const beat = 1 + 0.1 * Math.sin(time * 50);
  air.puff(
    act.x,
    act.y + 5.5,
    act.z - 6,
    (2.4 + far * 0.022) * beat,
    LOOKS.spot,
    Math.min(0.8, Math.max(0, far - 50) / 110),
  );
}

/** A line of light from `from` to `to`, thin and even on the picture however far off, and brightest at its head. */
function trail(air: Air, from: Vector3, to: Vector3, share: number): void {
  const parts = 16;
  const near = air.off(from);
  const far = air.off(to);
  // The pieces are as long as each other on the picture, and so not along the line.
  const along = (s: number): number => (s * near) / (far + s * (near - far));
  for (let i = 0; i < parts; i++) {
    const s = i / parts;
    c.lerpVectors(from, to, along(s));
    d.lerpVectors(from, to, Math.min(1, along((i + 1.06) / parts)));
    const wide = (air.off(c) + air.off(d)) / 2;
    air.streak(c, d, wide * (0.0009 + 0.0016 * s), LOOKS.line, share * (0.06 + 0.9 * s ** 1.6));
  }
}

/** Round the pose and the dive: bright grains that drift by, then rush up past, and the line it leaves going down. */
export function poseAir(air: Air, { ms, time, cues, act, back, size, tuning }: Weather): void {
  const { sparks, streaks } = tuning.launchWorld;
  const { open, dive, beat, end } = cues;
  // What the thrusters throw as they open.
  const t = ms - open;
  if (t > 0 && t < 1500) {
    const s = settle(t / 1500, 2.2);
    for (let i = 0; i < 70; i++) {
      const way = i % 2 ? 1 : -1;
      const angle = spread(i, 81) * 1.5;
      const far = 1 + s * (5 + spread(i, 82) * 13);
      const step = 0.5 + 1.2 * (1 - s);
      const vx = way * Math.sin(angle);
      const vy = -Math.cos(angle) * 0.75;
      a.set(back.x + vx * far, back.y + vy * far, back.z - 0.6 - far * 0.3);
      b.set(a.x + vx * step, a.y + vy * step, a.z - step * 0.3);
      air.streak(a, b, 0.032, LOOKS.ember, (1 - t / 1500) * 0.9 * sparks);
    }
  }
  const falls = lateGo(span(ms, dive - beat * 0.2, end), 1.7);
  for (let i = 0; i < 60; i++) {
    const x = (spread(i, 83) - 0.5) * 44;
    const y = ((spread(i, 84) * 40 + time * 0.8 + falls * (90 + spread(i, 86) * 150)) % 40) - 14;
    const z = POSE_AT + (spread(i, 85) - 0.6) * 30;
    a.set(x, y, z);
    b.set(x, y - 0.05 - falls * 5, z + falls * 3);
    air.streak(a, b, 0.018, LOOKS.streak, (0.35 - falls * 0.15) * streaks);
  }
  const gone = span(ms, dive + beat * 0.4, end);
  if (gone <= 0) return;
  // From far off all that is left of it is the light it leaves.
  b.set(act.x, act.y + size.top * 0.5, act.z);
  a.set(0, size.top * 0.5, POSE_AT);
  trail(air, a, b, span(gone, 0, 0.3));
  // The light itself is drawn before the mech, not in the middle of it.
  const far = air.off(b);
  b.y += 4;
  b.z += 6;
  air.puff(b.x, b.y, b.z, 1.2 + far * 0.014, LOOKS.spot, span(far, 40, 260));
}
