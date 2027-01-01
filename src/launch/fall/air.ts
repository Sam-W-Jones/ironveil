import { Vector3 } from 'three';
import { LOOKS, type Air } from '../air';
import { lateGo, settle, smooth, span, spread } from '../curve';
import type { Weather } from '../weather';
import { aboveAt } from './path';
import type { Smoke } from './laying';

/** What flies past in the fall: thin lines of air, fire that streams off the mech, smoke over the works, and the dust it blows off the yard. */

const a = new Vector3();
const b = new Vector3();
const TAU = Math.PI * 2;

/** From the ship to the cloud. */
export function fallingAir(air: Air, weather: Weather): void {
  const { ms, cues, act, size, tuning } = weather;
  const { streaks, sparks } = tuning.launchWorld;
  const { tip, burn, cloud, beat } = cues;
  const middle = act.y + size.top * 0.5;
  const speed = 0.12 + 0.3 * smooth(span(ms, tip, burn)) + 0.58 * smooth(span(ms, burn, cloud));
  // Grains of ice that hang about it at first, and are drawn out into lines as the air thickens.
  const gone = travelled(ms, tip, cloud, beat);
  const shown = streaks * (1 - smooth(span(ms, cloud, cloud + beat)));
  for (let i = 0; i < 90; i++) {
    const angle = spread(i, 101) * TAU;
    const out = 7 + spread(i, 102) * 34;
    const y = middle - 70 + ((spread(i, 103) * 130 + gone * (0.75 + 0.5 * spread(i, 104))) % 130);
    const long = 0.06 + speed * speed * (7 + 9 * spread(i, 105));
    a.set(act.x + Math.cos(angle) * out, y, act.z + Math.sin(angle) * out);
    b.copy(a).setY(y - long);
    const seen = Math.min(1, 5 * Math.min((y - middle + 70) / 130, 1 - (y - middle + 70) / 130));
    const thin = Math.max(0.02, air.off(a) * 0.0011);
    air.streak(a, b, thin, LOOKS.streak, 0.42 * shown * seen * air.clear(a.x, a.y, a.z, 9));
  }
  if (act.heat > 0) embers(air, weather, sparks * tuning.launchFall.stream * act.heat);
}

/** How far the air has gone by, in model units: faster and faster. */
const travelled = (ms: number, tip: number, cloud: number, beat: number): number => {
  const t = span(ms, tip, cloud + beat);
  return 1500 * t ** 2.6 + 60 * t;
};

/** Fire torn off what is foremost: it streams back over the mech and past the lens. */
function embers(air: Air, { time, act, size }: Weather, bright: number): void {
  const half = size.top * 0.5;
  const [sin, cos] = [Math.sin(act.pitch), Math.cos(act.pitch)];
  for (let i = 0; i < 120; i++) {
    const life = 0.22 + spread(i, 111) * 0.3;
    const turn = time / life + spread(i, 112);
    const age = turn % 1;
    const round = Math.floor(turn) % 97;
    // Struck off somewhere along it, more of them toward its head.
    const along = 1.05 - 1.7 * spread(i, 113 + round) ** 1.5;
    const across = (spread(i, 114 + round) - 0.5) * 2;
    const x = act.x + across * size.half * (1 - 0.35 * Math.abs(along));
    const fly = (s: number, out: Vector3): Vector3 =>
      out.set(
        x + across * s * 5 + (spread(i, 115 + round) - 0.5) * 2.5 * s,
        act.y + half + cos * along * half - 1.1 + 30 * s ** 1.35,
        act.z + sin * along * half - 1.2 * s,
      );
    fly(age, a);
    // Most are flakes that hardly draw out; the rest are broad rags of flame, too faint to flicker.
    const flake = i % 5 !== 0;
    fly(Math.max(0, age - (flake ? 0.03 + 0.04 * spread(i, 116) : 0.24)), b);
    const seen = (1 - age) * Math.min(1, age * 8) * air.clear(a.x, a.y, a.z, 5);
    if (flake) air.streak(a, b, 0.05 * (1 + age), LOOKS.ember, 0.7 * seen * bright);
    else air.streak(a, b, 0.5 * (1 + age * 1.6), LOOKS.haze, 0.34 * seen * bright);
  }
}

/** Under the cloud: `at` is where the yard is. */
export function groundAir(
  air: Air,
  { ms, time, cues, act, tuning }: Weather,
  at: Vector3,
  stacks: readonly Smoke[],
): void {
  const { vapour, streaks } = tuning.launchWorld;
  const { smoke } = tuning.launchFall;
  stacks.forEach(({ x, y, z }, i) => {
    // It leans the same way over all of them, and is lit where it leaves.
    for (let k = 0; k < 7; k++) {
      const s = (k + 0.5) / 7;
      const wide = 9 + s * 62;
      air.puff(
        at.x + x + s * 150 + Math.sin(k * 2.1 + i) * 8,
        at.y + y + s * 95 + Math.sin(time * 0.4 + k) * 1.5,
        at.z + z + s * 40,
        wide,
        k < 3 ? LOOKS.warmVapour : LOOKS.vapour,
        smoke * vapour * 0.24 * (1 - s) ** 1.4,
      );
    }
  });
  const above = aboveAt(ms, cues);
  // Thin rain of the cloud it brought with it.
  const wet = streaks * 0.3 * (1 - 0.6 * smooth(span(ms, cues.brake, cues.end)));
  for (let i = 0; i < 60; i++) {
    const angle = spread(i, 121) * TAU;
    const out = 6 + spread(i, 122) * 30;
    const y = act.y - 34 + ((spread(i, 123) * 70 + time * 95 * (0.8 + 0.4 * spread(i, 124))) % 70);
    a.set(Math.cos(angle) * out, y, act.z + Math.sin(angle) * out);
    b.copy(a).setY(y - 5);
    const seen = Math.min(1, 4 * Math.min((y - act.y + 34) / 70, 1 - (y - act.y + 34) / 70));
    air.streak(
      a,
      b,
      Math.max(0.02, air.off(a) * 0.0009),
      LOOKS.streak,
      wet * seen * air.clear(a.x, y, a.z, 9),
    );
  }
  // Its fire reaches the yard before it does, and blows it clean.
  const close = lateGo(1 - span(above, 10, 90), 1.4);
  if (close <= 0) return;
  for (let i = 0; i < 44; i++) {
    const age = (spread(i, 131) + time * (1.5 + spread(i, 132))) % 1;
    const angle = spread(i, 133) * TAU;
    const far = 3 + settle(age, 1.6) * (16 + 24 * spread(i, 134));
    air.puff(
      at.x + Math.cos(angle) * far,
      at.y + 0.6 + age * 2.4,
      at.z + Math.sin(angle) * far,
      2.4 + age * 6,
      LOOKS.warmVapour,
      0.17 * close * (1 - age) * Math.min(1, age * 6) * vapour,
    );
  }
}
