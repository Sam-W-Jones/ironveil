import type { World } from '../../src/sim/world';
import { closestSquared } from '../../src/sim/hits';

/**
 * Names the attack that hurt the mech: `enemy pattern`. The store keeps only
 * who fired a bullet (makers.ts), so the pattern is found from the bullet's
 * size and speed among those the enemy can fire, and those their bursts do.
 */
export function attackLabel(world: World, near: readonly Near[]): string {
  const { run, content } = world;
  const cause = run?.stats.lastHit;
  if (!cause) return 'unknown';
  const who = cause.enemyId ?? 'heat';
  if (cause.kind === 'heat') return 'heat';
  if (cause.kind === 'body') return `${who} body`;
  const def = cause.enemyId ? content.enemies.get(cause.enemyId) : undefined;
  const ids = new Set<string>();
  const visit = (id: string): void => {
    if (ids.has(id)) return;
    ids.add(id);
    const burst = content.patterns.get(id)?.burst;
    if (burst) visit(burst);
  };
  for (const a of [...(def?.attacks ?? []), ...(def?.phases.flatMap((p) => p.attacks) ?? [])]) {
    if (a.kind === 'fire') visit(a.patternId);
  }
  if (cause.kind === 'shell') {
    const lob = [...ids].find((id) => content.patterns.get(id)?.lob);
    return `${who} ${lob ?? 'shell'}`;
  }
  const b = culprit(world, near);
  if (!b) return `${who} bullet`;
  const speed = Math.hypot(b.vx, b.vy) * 60;
  let pick: string | null = null;
  let off = Infinity;
  for (const id of ids) {
    const p = content.patterns.get(id)!;
    if (p.lob || Math.abs(p.bulletRadius - b.r) > 0.01) continue;
    const gap = Math.abs(p.speed - speed / world.enemyBullets.pace) / Math.max(1, p.speed);
    if (gap < off) [pick, off] = [id, gap];
  }
  return `${who} ${pick ?? 'bullet'}`;
}

/** The bullets close enough to the mech to be the one that hits it this step, as they are before it. */
export interface Near {
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly r: number;
  readonly origin: string | null;
  readonly px: number;
  readonly py: number;
}

export function nearBullets(world: World): Near[] {
  const { enemyBullets: b, player } = world;
  const out: Near[] = [];
  for (let i = 0; i < b.count; i++) {
    const [dx, dy] = [b.x[i] - player.x, b.y[i] - player.y];
    if (Math.abs(dx) > 90 + Math.abs(b.vx[i]) || Math.abs(dy) > 90 + Math.abs(b.vy[i])) continue;
    if (b.phantom[i] > 0) continue;
    const origin = b.origin[i] < 0 ? null : b.makerIds[b.origin[i]];
    out.push({
      x: b.x[i],
      y: b.y[i],
      vx: b.vx[i],
      vy: b.vy[i],
      r: b.radius[i],
      origin,
      px: player.x,
      py: player.y,
    });
    if (out.length >= 24) break;
  }
  return out;
}

/** Which of the bullets that were near is the one that met the mech in the step just taken. */
export function culprit(world: World, near: readonly Near[]): Near | null {
  const { player } = world;
  let best: Near | null = null;
  let least = Infinity;
  for (const b of near) {
    const [sx, sy] = [b.x - b.px, b.y - b.py];
    const dx = b.vx - (player.x - b.px);
    const dy = b.vy - (player.y - b.py);
    const gap = closestSquared(sx, sy, dx, dy);
    if (gap < least) {
      least = gap;
      best = b;
    }
  }
  return best;
}
