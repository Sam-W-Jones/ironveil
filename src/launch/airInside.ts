import { Vector3 } from 'three';
import { LOOKS, type Air } from './air';
import { lateGo, settle, shock, span, spread } from './curve';
import { RAIL } from './railKits';
import type { Cues } from './timeline';
import type { Weather } from './weather';

/** What is in the air inside the ship: dust, vapour and sparks, in the breech and down the barrel. */

const a = new Vector3();
const b = new Vector3();
const TAU = Math.PI * 2;

/** In the breech, up to the shot: dust in the lamps' light, the landing, the clamps' blows, the vents. */
export function breechAir(air: Air, { ms, time, cues, size, back, tuning }: Weather): void {
  const { vapour, sparks } = tuning.launchWorld;
  for (let i = 0; i < 70; i++) {
    const x = (spread(i, 1) - 0.5) * 26 + Math.sin(time * 0.3 + i) * 0.5;
    const y = ((spread(i, 2) * 22 + time * (0.15 + spread(i, 4) * 0.3)) % 22) - 0.5;
    const z = (spread(i, 3) - 0.5) * 34 - 4;
    air.puff(x, y, z, 0.03 + spread(i, 5) * 0.05, LOOKS.mote, 0.5 * air.clear(x, y, z, 7));
  }
  // The landing pushes the air out from under it, along the floor.
  const landed = ms - cues.touch;
  if (landed > 0 && landed < 1900) {
    const out = settle(landed / 1900, 3);
    const share = (1 - lateGo(landed / 1900, 0.8)) * 0.15 * vapour;
    for (let i = 0; i < 26; i++) {
      const angle = ((i + spread(i, 6)) / 26) * TAU;
      const far = 3 + out * (6 + spread(i, 7) * 5);
      air.puff(
        Math.cos(angle) * far,
        -0.7 + out * (0.9 + spread(i, 8)),
        Math.sin(angle) * far,
        1.2 + out * 2.6,
        LOOKS.warmVapour,
        share,
      );
    }
  }
  for (const [at, foot] of [
    [cues.lockLeft, size.feet.left],
    [cues.lockRight, size.feet.right],
  ] as const) {
    clampBlow(
      air,
      ms - at,
      foot.min.x + foot.max.x > 0 ? foot.max.x : foot.min.x,
      (foot.min.z + foot.max.z) / 2,
      vapour,
      sparks,
    );
  }
  vents(air, ms - cues.vent, back, vapour);
  charge(air, ms, time, cues, sparks);
}

/** A clamp shuts: sparks off its claws, and air let out of its rams to the side. */
function clampBlow(
  air: Air,
  t: number,
  x: number,
  z: number,
  vapour: number,
  sparks: number,
): void {
  if (t < 0 || t > 1100) return;
  const way = Math.sign(x);
  const s = t / 1000;
  for (let i = 0; i < 26 && t < 620; i++) {
    const speed = 5 + spread(i, 11) * 13;
    const angle = (spread(i, 12) - 0.5) * 2.6;
    const vx = way * Math.cos(angle) * speed;
    const vz = Math.sin(angle) * speed;
    const vy = 2 + spread(i, 13) * 8;
    const fly = (at: number, out: Vector3): Vector3 =>
      out.set(x + vx * at, Math.max(-0.1, 0.9 + vy * at - 17 * at * at), z + vz * at);
    air.streak(
      fly(Math.max(0, s - 0.045), a),
      fly(s, b),
      0.014,
      LOOKS.spark,
      (1 - t / 620) * sparks,
    );
  }
  for (let i = 0; i < 12; i++) {
    const out = settle(s / 1.1, 2.4) * (2.5 + spread(i, 14) * 4);
    air.puff(
      x + way * (0.6 + out),
      0.1 + out * 0.22 + spread(i, 15) * 0.5,
      z + (spread(i, 16) - 0.5) * (1 + out),
      0.35 + out * 0.5,
      LOOKS.vapour,
      0.3 * (1 - t / 1100) * vapour,
    );
  }
}

/** The vents on its back blow clear before they burn. */
function vents(air: Air, t: number, back: Vector3, vapour: number): void {
  for (let i = 0; i < 48; i++) {
    const way = i % 2 ? 1 : -1;
    const age = (t - spread(i, 24) * 170) / 480;
    if (age <= 0 || age >= 1) continue;
    // Drawn out along its way, so that together they are a jet and not a row of puffs.
    const far = 0.3 + settle(age, 2) * (3.4 + spread(i, 21) * 3);
    const up = 0.28 + (spread(i, 22) - 0.5) * 0.34;
    const aft = -0.42 + (spread(i, 23) - 0.5) * 0.34;
    const reach = (out: number, at: Vector3): Vector3 =>
      at.set(back.x + way * (0.6 + out * 0.86), back.y + 0.4 + out * up, back.z - 0.5 + out * aft);
    air.streak(
      reach(far * 0.45, a),
      reach(far * 1.25, b),
      0.12 + far * 0.13,
      LOOKS.vapour,
      0.3 * (1 - age) ** 1.5 * vapour,
    );
  }
}

/** The rails take their charge: cold sparks creep along them toward the sled, more and more of them. */
function charge(air: Air, ms: number, time: number, cues: Cues, sparks: number): void {
  const full = lateGo(span(ms, cues.shots.rails.from, cues.fire), 1.5);
  if (full <= 0) return;
  for (let i = 0; i < 54; i++) {
    if (spread(i, 31) > full) continue;
    const beat = Math.floor(time * 26 + spread(i, 32) * 9);
    const z = -7 + spread(i, 33 + beat) * 34;
    const x = (i % 2 ? 1 : -1) * RAIL.x + (spread(i, 34 + beat) - 0.5) * 0.7;
    a.set(x, RAIL.top + 0.1, z);
    b.set(
      x + (spread(i, 35 + beat) - 0.5) * 1.3,
      RAIL.top + 0.2 + spread(i, 36 + beat) * 1.2,
      z + (spread(i, 37 + beat) - 0.5) * 2.4,
    );
    air.streak(a, b, 0.022, LOOKS.coldSpark, 0.8 * full * sparks);
  }
}

/** Beside the rail, as it goes past: what it tears off the rails, and the air it drags after it. */
export function passAir(air: Air, { ms, cues, act, tuning }: Weather): void {
  const t = ms - cues.fire;
  const { vapour, sparks } = tuning.launchWorld;
  // The breech behind it is full of light and smoke at once.
  const burst = shock(ms, cues.fire, 420, 20) * tuning.launchLight.flash;
  air.puff(0, 4, -3, 15, LOOKS.coldGlow, burst * 0.75);
  air.puff(0, 4, -6, 24, LOOKS.warmVapour, settle(t / 200) * 0.3 * vapour);
  const reach = Math.max(0, act.z);
  // Each spark is struck where the sled was, and flies on after it.
  for (let i = 0; i < 230; i++) {
    const z = spread(i, 41) * reach;
    const age = passed(z, reach, t) / 1000;
    if (age < 0 || age > 0.5) continue;
    const way = i % 2 ? 1 : -1;
    const vz = 70 + spread(i, 42) * 190;
    const vx = (spread(i, 43) - 0.4) * 26 * way;
    const vy = 5 + spread(i, 44) * 32;
    const fly = (at: number, out: Vector3): Vector3 =>
      out.set(
        way * RAIL.x + vx * at,
        Math.max(RAIL.top - 0.3, RAIL.top + vy * at - 60 * at * at),
        z + vz * at * (1 - at * 0.5),
      );
    const long = 0.014 + spread(i, 45) * 0.012;
    air.streak(
      fly(Math.max(0, age - long), a),
      fly(age, b),
      0.045,
      i % 5 ? LOOKS.spark : LOOKS.coldSpark,
      (1 - age / 0.5) * sparks,
    );
  }
  for (let i = 0; i < 60; i++) {
    const z = ((i + spread(i, 46)) / 60) * reach;
    const age = passed(z, reach, t) / 1000;
    if (age < 0) continue;
    const angle = spread(i, 47) * TAU;
    const wide = 2.5 + age * 9;
    air.puff(
      Math.cos(angle) * wide,
      3 + Math.sin(angle) * wide * 0.7,
      z + age * 60,
      1.4 + age * 11,
      i % 3 ? LOOKS.vapour : LOOKS.warmVapour,
      0.26 * Math.exp(-age * 3.4) * vapour,
    );
  }
}

/** How long ago, in milliseconds, the sled went by `z`, now that it is at `reach` after `t`: it went as the power 2.3 of the time. */
const passed = (z: number, reach: number, t: number): number =>
  t - t * (z / Math.max(1e-3, reach)) ** (1 / 2.3);

/** With it in the barrel: fire off the shoes of the sled, and streaks of light past the lens. */
export function rideAir(air: Air, { ms, time, cues, size, tuning }: Weather): void {
  const { sparks, streaks } = tuning.launchWorld;
  const { ride } = cues.shots;
  const speed = 0.6 + 0.4 * span(ms, ride.from, ride.to);
  for (let i = 0; i < 170; i++) {
    const life = 0.1 + spread(i, 51) * 0.22;
    const turn = time / life + spread(i, 52);
    const age = (turn % 1) * life;
    const round = Math.floor(turn);
    const way = i % 2 ? 1 : -1;
    const vz = -(110 + spread(i, 53 + round) * 190) * speed;
    const vx = way * (spread(i, 54 + round) * 26 - 4);
    const vy = 4 + spread(i, 55 + round) * 30;
    const from = (spread(i, 56 + round) - 0.3) * -7;
    const fly = (at: number, out: Vector3): Vector3 =>
      out.set(
        way * (RAIL.x + 0.4) + vx * at,
        RAIL.top + 0.2 + vy * at - 40 * at * at,
        from + vz * at,
      );
    air.streak(
      fly(Math.max(0, age - 0.017), a),
      fly(age, b),
      0.05,
      LOOKS.spark,
      (1 - age / life) * sparks,
    );
  }
  // Streaks run past the mech from the camera's side toward the dark behind.
  for (let i = 0; i < 90; i++) {
    const angle = spread(i, 61) * TAU;
    const far = size.half + 1.2 + spread(i, 62) * 2.4;
    const long = 9 + spread(i, 63) * 22;
    const z = 34 - ((time * (260 + spread(i, 64) * 160) * speed + spread(i, 65) * 190) % 190);
    a.set(Math.cos(angle) * far, 5.4 + Math.sin(angle) * far * 0.9, z);
    b.copy(a).setZ(z - long);
    air.streak(a, b, 0.03 + spread(i, 66) * 0.03, LOOKS.streak, 0.5 * streaks * speed);
  }
}
