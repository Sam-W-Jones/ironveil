import type { MechStats } from './build';
import { isPhantom, removeBullet } from './bullets';
import { letBurst, type Burst, type CollapseSettings } from './collapse';
import { isTarget } from './enemy';
import { hurtNear } from './enemyHits';
import { pullEnemy, shoveEnemy } from './enemyShove';
import type { Muzzle } from './patterns';
import { clearRun } from './sight';
import type { GearSlot } from './slots';
import { noteRound } from './struck';
import { STEPS_PER_SECOND, stepsIn } from './time';
import { giveBack, takeIn, type Taken } from './turned';
import type { World } from './world';

/**
 * A point that draws things in (Phase 12: an arm's `sink`). It flies to where
 * you point, or to the cover before it, and opens there: enemies are dragged
 * toward it, and enemy bullets bend round into it and are held. Then it lets go
 * of it all at once: the bullets fly out every way as yours, and what stands
 * round it is hurt and thrown.
 */
export interface SinkSettings {
  readonly range: number;
  readonly speed: number;
  readonly radius: number;
  readonly holdMs: number;
  readonly pull: number;
  readonly holds: number;
  readonly letGo: { readonly radius: number; readonly damage: number; readonly shove: number };
  /** For one that draws in your bursts too: see collapse.ts. */
  readonly bursts?: CollapseSettings;
}

export interface Sink {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  /** Where it is thrown to, and how many steps it still flies. */
  readonly toX: number;
  readonly toY: number;
  flight: number;
  /** Steps since it opened. */
  age: number;
  /** How long it stays open, in steps. */
  readonly steps: number;
  /** The bullets it holds. */
  readonly held: Taken[];
  /** The bursts it holds. */
  readonly bursts: Burst[];
  readonly settings: SinkSettings;
  /** What its blow is multiplied by: see hitScale.ts. */
  readonly scale: number;
  /** The arm it was thrown from. */
  readonly slot: GearSlot;
}

/** The most open at once. */
const MAX_SINKS = 8;

/** Throws one from an arm toward the aim point. */
export function throwSink(
  world: World,
  muzzle: Muzzle,
  settings: SinkSettings,
  scale: number,
  slot: GearSlot,
): void {
  const { sinks, arena, tally } = world;
  const { x, y, facing, target } = muzzle;
  const wanted = target ? Math.hypot(target.x - x, target.y - y) : settings.range;
  const far = clearRun(muzzle, facing, 4, Math.min(settings.range, wanted), arena);
  if (sinks.length >= MAX_SINKS) sinks.shift();
  sinks.push({
    ...{ x, y, prevX: x, prevY: y },
    ...{ toX: x + Math.cos(facing) * far, toY: y + Math.sin(facing) * far },
    flight: Math.ceil((far / settings.speed) * STEPS_PER_SECOND),
    ...{ age: 0, steps: Math.max(1, Math.round(stepsIn(settings.holdMs))) },
    ...{ held: [], bursts: [], settings, scale, slot },
  });
  tally.strange.throws += 1;
}

/** Runs them all for one step. Returns how many enemies those that let go in it hurt. */
export function stepSinks(world: World, stats: MechStats): number {
  const { sinks } = world;
  let hits = 0;
  let kept = 0;
  for (const sink of sinks) {
    sink.prevX = sink.x;
    sink.prevY = sink.y;
    if (sink.flight > 0) {
      sink.x += (sink.toX - sink.x) / sink.flight;
      sink.y += (sink.toY - sink.y) / sink.flight;
      sink.flight -= 1;
    } else if (sink.age < sink.steps) {
      sink.age += 1;
      drag(world, sink);
      drawIn(world, sink);
    } else {
      hits += openUp(world, stats, sink);
      continue;
    }
    sinks[kept] = sink;
    kept += 1;
  }
  sinks.length = kept;
  return hits;
}

/** Drags the enemies in its reach toward it, but for one that must stay where it is. */
function drag({ enemies, arena, tuning }: World, { x, y, settings }: Sink): void {
  const most = settings.pull / STEPS_PER_SECOND;
  for (const enemy of enemies) {
    if (!isTarget(enemy, tuning.enemies)) continue;
    const dx = x - enemy.x;
    const dy = y - enemy.y;
    const far = Math.hypot(dx, dy);
    if (far < 1 || far >= settings.radius + enemy.def.radius) continue;
    const part = Math.min(far, most) / far;
    pullEnemy(enemy, dx * part, dy * part, arena);
  }
}

/** Bends the enemy bullets in its reach round into it, and takes in those that are there. */
function drawIn(world: World, { x, y, held, settings }: Sink): void {
  const { enemyBullets: theirs, tuning } = world;
  const { bend, mouth } = tuning.strangeSink;
  // From the end, so the bullet a removal moves into slot i has been seen to.
  for (let i = theirs.count - 1; i >= 0; i--) {
    if (isPhantom(theirs, i) || held.length >= settings.holds) continue;
    const dx = x - theirs.x[i];
    const dy = y - theirs.y[i];
    const far = Math.hypot(dx, dy);
    if (far >= settings.radius) continue;
    if (far < mouth + theirs.radius[i]) {
      held.push(takeIn(theirs, i));
      removeBullet(theirs, i);
      continue;
    }
    const vx = theirs.vx[i];
    const vy = theirs.vy[i];
    // The angle from its heading to the middle, from -π to π. One at rest heads straight there.
    const lies = vx === 0 && vy === 0;
    const off = lies ? 0 : Math.atan2(vx * dy - vy * dx, vx * dx + vy * dy);
    const heading = (lies ? Math.atan2(dy, dx) : Math.atan2(vy, vx)) + off * bend;
    // All come to one speed, or a quick one would only circle it.
    const speed =
      Math.hypot(vx, vy) * (1 - bend) + (tuning.strangeSink.speed / STEPS_PER_SECOND) * bend;
    theirs.vx[i] = Math.cos(heading) * speed;
    theirs.vy[i] = Math.sin(heading) * speed;
  }
}

/** Lets go of all it holds. */
function openUp(world: World, stats: MechStats, sink: Sink): number {
  const { x, y, held, settings, toX, toY, scale, slot } = sink;
  const { enemies, tuning, tally } = world;
  const { radius, damage, shove } = settings.letGo;
  held.forEach((taken, k) => {
    // Evenly round, from the way it was thrown on: the same throw always opens the same way.
    const angle = (2 * Math.PI * (k + 0.5)) / held.length + Math.atan2(toY, toX);
    giveBack(world, taken, x, y, angle);
  });
  const near = enemies.filter((enemy) => isTarget(enemy, tuning.enemies));
  for (const enemy of near) {
    if (Math.hypot(enemy.x - x, enemy.y - y) >= radius + enemy.def.radius) continue;
    shoveEnemy(enemy, Math.atan2(enemy.y - y, enemy.x - x), shove);
  }
  tally.strange.letsGo += 1;
  noteRound(world, stats, slot, near, sink, radius);
  return hurtNear(near, x, y, radius, damage * scale) + letBurst(world, sink, near);
}
