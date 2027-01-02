import { it } from 'vitest';
import type { EnemyDef } from '../../src/data/schemas';
import { putPart, type Build, type SlotName } from '../../src/sim/build';
import { createEnemy, type Enemy } from '../../src/sim/enemies';
import { NO_INPUT, type PlayerInput } from '../../src/sim/player';
import { GEAR_SLOTS } from '../../src/sim/slots';
import { statsOf, step, type World } from '../../src/sim/world';
import { makeWorld } from '../unit/worlds';
import { Pilot } from './pilot';
import { SKILLS } from './skills';

/**
 * `npm run balance:arms`: what each arm that has a beat of its own deals in
 * twenty seconds, to one large enemy and to a crowd, and the heat it makes:
 * in the hands of the pilot, and of a script that stands where it is best.
 * Then how many steps pass from a press to the first thing it hurts, when the
 * press is let go in the next step. `ARMS=rail,pile` measures only those.
 */

declare const process: { readonly env: Readonly<Record<string, string | undefined>> };
const SECONDS = 20;
const ONLY = process.env.ARMS?.split(',');

interface Entry {
  readonly name: string;
  readonly parts: Partial<Build>;
  /** How far off the enemy stands for the script: an arm's length for a melee arm. */
  readonly near?: boolean;
  /** It keeps moving, for what goes by speed. */
  readonly runs?: boolean;
}
const melee = (name: string, parts: Partial<Build>, more: Partial<Entry> = {}): Entry => ({
  ...{ name, parts, near: true },
  ...more,
});

const ENTRIES: readonly Entry[] = [
  { name: 'rail', parts: { leftArm: 'charge-lance' } },
  { name: 'rail ^thunderhead', parts: { leftArm: 'charge-lance^thunderhead' } },
  { name: 'rail ^quickdraw', parts: { leftArm: 'charge-lance^quickdraw' } },
  { name: 'two rails', parts: { leftArm: 'charge-lance', rightArm: 'charge-lance' } },
  melee('arc blade', { leftArm: 'arc-blade' }),
  melee('long edge', { leftArm: 'arc-blade', rightArm: 'charge-lance' }),
  melee('pile', { leftArm: 'pile-driver' }),
  melee('pile ^through', { leftArm: 'pile-driver^through' }),
  melee('pile ^counterweight', { leftArm: 'pile-driver^counterweight' }),
  melee('throughwall', { leftArm: 'pile-driver', legs: 'slip-legs' }),
  melee('ball', { leftArm: 'wrecking-ball' }),
  melee('ball ^weights', { leftArm: 'wrecking-ball^weights' }),
  melee('ball ^demolition', { leftArm: 'wrecking-ball^demolition' }),
  melee('pendulum', { leftArm: 'wrecking-ball', legs: 'hover-legs' }, { runs: true }),
  melee('maul', { leftArm: 'shock-maul' }),
  melee('maul ^aftershock', { leftArm: 'shock-maul^aftershock' }),
  { name: 'pod', parts: { leftArm: 'missile-pod' } },
  { name: 'pod ^painted', parts: { leftArm: 'missile-pod^painted' } },
  { name: 'painted + rack', parts: { leftArm: 'missile-pod^painted', back: 'missile-rack' } },
  { name: 'orrery', parts: { leftArm: 'orrery' } },
  melee('orrery near', { leftArm: 'orrery' }),
  { name: 'cutter', parts: { leftArm: 'beam-cutter' } },
  { name: 'bank + cutter', parts: { leftArm: 'beam-cutter', back: 'capacitor-bank' } },
  { name: 'bank + rail', parts: { leftArm: 'charge-lance', back: 'capacitor-bank' } },
  {
    name: 'bank ^overcharge + cutter',
    parts: { leftArm: 'beam-cutter', back: 'capacitor-bank^overcharge' },
  },
  {
    name: 'bank ^split + cutter',
    parts: { leftArm: 'beam-cutter', back: 'capacitor-bank^split' },
  },
  { name: 'Breaker', parts: { leftArm: 'scattergun', rightArm: 'charge-lance' } },
];

function fitted(parts: Partial<Build>, seed: number): World {
  const world = makeWorld(seed, 0);
  const all = { head: null, back: null, leftArm: null, rightArm: null, ...parts };
  for (const [slot, id] of Object.entries(all))
    putPart(world.player.build, slot as SlotName, id as string);
  world.arena = { ...world.arena, cover: [] };
  return world;
}

function dummy(world: World, x: number, y: number, radius: number): Enemy {
  const husk = world.content.enemies.get('husk')!;
  const def: EnemyDef = {
    ...husk,
    ...{ health: 1e9, moveSpeed: 0, contactDamage: 0, radius },
    attacks: [{ ...husk.attacks[0]!, cooldownMs: 1e9 }],
  };
  const enemy = createEnemy(world.enemies.length + 100, def, { x, y }, 0, world.rng);
  enemy.idle = 0;
  enemy.age = 10_000;
  world.enemies.push(enemy);
  return enemy;
}

type Scene = 'boss' | 'crowd';

/** Where each enemy of the script's scene stands from the mech. */
function placed(scene: Scene, near: boolean): { x: number; y: number; r: number }[] {
  if (scene === 'boss') return [{ x: near ? 76 : 200, y: 0, r: 46 }];
  const spots: { x: number; y: number; r: number }[] = [];
  for (let k = 0; k < 5; k++) {
    const a = (k * 2 * Math.PI) / 5;
    spots.push({ x: Math.cos(a) * 62, y: Math.sin(a) * 62, r: 14 });
  }
  for (const [d, deg] of [
    ...[
      [150, 0],
      [230, 0],
      [170, 24],
      [170, -24],
      [250, 15],
      [250, -15],
      [130, 40],
    ],
  ])
    spots.push({
      x: Math.cos((deg * Math.PI) / 180) * d,
      y: Math.sin((deg * Math.PI) / 180) * d,
      r: 14,
    });
  return spots;
}

/** How the script works the trigger: held for so many of every so many steps. */
type Hand = readonly [held: number, of: number];
const HANDS: readonly Hand[] = [
  [1, 1],
  [1, 2],
  [30, 40],
];

interface Out {
  readonly damage: number;
  readonly heat: number;
  readonly locked: number;
  readonly how: string;
}

/** The script: stands where it strikes best, stops before the limit, and takes the best of a few ways of working the trigger. */
function perfect(entry: Entry, scene: Scene): Out {
  let best: Out = { damage: -1, heat: 0, locked: 0, how: '' };
  for (const [on, beat] of HANDS) {
    for (const restart of [0.05, 0.35, 0.65]) {
      const world = fitted(entry.parts, 1);
      const spots = placed(scene, entry.near ?? false);
      const { player } = world;
      const all = spots.map(({ x, y, r }) => dummy(world, player.x + x, player.y + y, r));
      let easing = false;
      let [heatIn, locked] = [0, 0];
      const { heat } = player.weapon;
      const stats0 = statsOf(world);
      const shot = Math.max(...GEAR_SLOTS.map((s) => stats0.guns[s]?.heatPerShot ?? 0));
      let move = 0;
      for (let t = 0; t < SECONDS * 60; t++) {
        const capacity = statsOf(world).heat.capacity;
        if (heat.value + shot >= capacity) easing = true;
        else if (heat.value <= restart * capacity) easing = false;
        const fire = !easing && t % beat < on;
        // To and fro, for what goes by speed.
        if (t % 24 === 0) move = move === 1 ? -1 : 1;
        const input: PlayerInput = {
          ...NO_INPUT,
          aimAt: { x: player.x + 250, y: player.y },
          moveY: entry.runs ? move : 0,
          fire,
        };
        const was = heat.value;
        step(world, input);
        heatIn += Math.max(0, heat.value - was);
        if (heat.lockAge !== null) locked += 1;
        for (const [k, e] of all.entries()) {
          e.x = player.x + spots[k].x;
          e.y = player.y + spots[k].y;
        }
      }
      const damage = all.reduce((sum, e) => sum + e.harm, 0);
      if (damage > best.damage)
        best = {
          damage,
          heat: heatIn,
          locked: locked / SECONDS / 60,
          how: `${on} of ${beat}, ${restart}`,
        };
    }
  }
  return best;
}

/** The pilot against enemies that move but do no harm: one that goes round, or ten that come at it. */
function piloted(entry: Entry, scene: Scene): Out {
  const SEEDS = 4;
  let [damage, heatIn, locked] = [0, 0, 0];
  for (let seed = 1; seed <= SEEDS; seed++) {
    const world = fitted(entry.parts, seed);
    const { player } = world;
    const { heat } = player.weapon;
    const pilot = new Pilot(world, SKILLS.good, seed);
    const all: Enemy[] = [];
    const [cx, cy] = [player.x, player.y];
    const many = scene === 'boss' ? 1 : 10;
    for (let k = 0; k < many; k++) {
      const a = (k * 2 * Math.PI) / many + seed;
      const d = scene === 'boss' ? 200 : 150 + (k % 3) * 60;
      all.push(
        dummy(world, cx + Math.cos(a) * d, cy + Math.sin(a) * d, scene === 'boss' ? 46 : 14),
      );
    }
    for (let t = 0; t < SECONDS * 60; t++) {
      const was = heat.value;
      step(world, pilot.fightInput());
      heatIn += Math.max(0, heat.value - was);
      if (heat.lockAge !== null) locked += 1;
      for (const [k, e] of all.entries()) {
        e.prevX = e.x;
        e.prevY = e.y;
        if (scene === 'boss') {
          const a = t / 200 + seed;
          e.x = cx + Math.cos(a) * 170;
          e.y = cy + Math.sin(a) * 110;
        } else {
          // At the mech, no nearer than its own place round it, and each at a pace of its own.
          const a = (k * 2 * Math.PI) / many + seed;
          const to = { x: player.x + Math.cos(a) * 56, y: player.y + Math.sin(a) * 56 };
          const d = Math.hypot(to.x - e.x, to.y - e.y);
          const pace = Math.min(d, (70 + (k % 4) * 12) / 60);
          if (d > 0) {
            e.x += ((to.x - e.x) / d) * pace;
            e.y += ((to.y - e.y) / d) * pace;
          }
        }
      }
    }
    damage += all.reduce((sum, e) => sum + e.harm, 0) / SEEDS;
  }
  return { damage, heat: heatIn / SEEDS, locked: locked / SEEDS / SECONDS / 60, how: '' };
}

/** Steps from the press to the first harm, held for `held` steps. Null if nothing comes of it in four seconds. */
function pressed(entry: Entry, held: number): { first: number | null; damage: number } {
  const world = fitted(entry.parts, 1);
  const { player } = world;
  const spot = { x: player.x + (entry.near ? 76 : 120), y: player.y };
  const enemy = dummy(world, spot.x, spot.y, 46);
  for (let i = 0; i < 30; i++) step(world, { ...NO_INPUT, aimAt: { ...spot } });
  let first: number | null = null;
  for (let t = 1; t <= 240; t++) {
    step(world, { ...NO_INPUT, aimAt: { ...spot }, fire: t <= held });
    Object.assign(enemy, spot);
    if (first === null && enemy.harm > 0) first = t;
  }
  return { first, damage: enemy.harm };
}

it('measures the arms', () => {
  const cell = (o: Out): string =>
    `${o.damage.toFixed(0).padStart(6)} ${o.heat.toFixed(0).padStart(5)} ${String(Math.round(o.locked * 100)).padStart(3)}%`;
  const lines = [
    `${''.padEnd(26)}| script: boss       | script: crowd      | pilot: boss        | pilot: crowd       | a press of one step`,
    `${'arm'.padEnd(26)}| damage heat locked | damage heat locked | damage heat locked | damage heat locked | first harm, all harm; held for 2 s`,
  ];
  for (const entry of ENTRIES) {
    if (ONLY && !ONLY.some((each) => entry.name.includes(each))) continue;
    const [b, c] = [perfect(entry, 'boss'), perfect(entry, 'crowd')];
    const [pb, pc] = [piloted(entry, 'boss'), piloted(entry, 'crowd')];
    const [tap, hold] = [pressed(entry, 1), pressed(entry, 120)];
    lines.push(
      `${entry.name.padEnd(26)}| ${[b, c, pb, pc].map(cell).join(' | ')} | ${tap.first ?? 'never'}, ${tap.damage.toFixed(0)}; ${hold.first ?? 'never'}, ${hold.damage.toFixed(0)} | ${b.how} ${c.how}`,
    );
    console.log(lines.at(-1));
  }
  console.log(`\n${lines.join('\n')}`);
}, 7_200_000);
