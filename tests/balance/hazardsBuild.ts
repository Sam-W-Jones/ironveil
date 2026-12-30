import type { Arena } from '../../src/sim/arena';
import { spreadOffset } from '../../src/sim/patterns';
import { addMover, rayBlock, type Hazards } from './hazards';
import type { Skill } from './skills';
import { BULLET, type Seen, type SeenEnemy } from './seen';

/** Turns a snapshot, `dd` steps old, into what threatens the mech from now. */

export interface Frame {
  readonly arena: Arena;
  readonly seen: Seen;
  /** How many steps old the snapshot is. */
  readonly dd: number;
  /** Where the mech is now, how far it could get in the time it looks ahead, and how long that is. */
  readonly px: number;
  readonly py: number;
  readonly reach: number;
  readonly horizon: number;
  /** How fast bullets the enemies fire fly, as a share of their pattern's speed. */
  readonly pace: number;
  readonly skill: Skill;
}

/** A number from 0 to 1 that depends only on `key`. */
const hash = (key: number): number => ((Math.imul(key | 0, 2654435761) >>> 0) % 100000) / 100000;

export function buildHazards(f: Frame, hz: Hazards): void {
  bullets(f, hz);
  for (const s of f.seen.shells) {
    const at = s.left - f.dd;
    if (at < 1 || at > f.horizon + 30) continue;
    if (s.damage > 0) addMover(hz, [s.x, s.y, 0, 0, s.radius, at], at, at + 1, s.damage, 6, 0);
    if (s.burst) burst(f, hz, s, at);
  }
  for (const e of f.seen.enemies) enemy(f, hz, e);
}

function bullets(f: Frame, hz: Hazards): void {
  const { seen, dd, px, py, reach, horizon, arena } = f;
  const d = seen.bullets;
  for (let i = 0; i < seen.count; i++) {
    const k = i * BULLET.size;
    const [vx, vy, r] = [d[k + 2], d[k + 3], d[k + 4]];
    const [x, y] = [d[k] + vx * dd, d[k + 1] + vy * dd];
    const speed = Math.hypot(vx, vy);
    // Out of reach for the whole time: not worth a look.
    const gap = Math.hypot(x - px, y - py) - reach - r;
    if (gap > speed * horizon) continue;
    const left = Math.min(
      horizon,
      d[k + 7] - dd,
      speed > 0 ? (d[k + 6] - speed * dd) / speed : Infinity,
    );
    if (left <= 0) continue;
    if (d[k + 8] > 0) {
      if (hz.homers.length < 12)
        hz.homers.push({ x, y, vx, vy, r, w: d[k + 5], turn: d[k + 8], to: left });
      continue;
    }
    // Before the mech is near the path, or past it, it is no threat: cheap test first.
    const t =
      speed > 0
        ? Math.max(0, Math.min(left, ((px - x) * vx + (py - y) * vy) / (speed * speed)))
        : 0;
    if (Math.hypot(x + vx * t - px, y + vy * t - py) > reach + r + 20) continue;
    const block = rayBlock(x, y, vx, vy, r, left, arena);
    addMover(hz, [x, y, vx, vy, r, 0], 0, block, d[k + 5], 16, 1);
  }
}

function enemy(f: Frame, hz: Hazards, e: SeenEnemy): void {
  const { dd, horizon, skill } = f;
  if (!e.active) return;
  const reads = hash(e.warnKey) < skill.reads;
  const [x, y] = [e.x + e.vx * dd, e.y + e.vy * dd];
  if (e.contact > 0) {
    addMover(hz, [x, y, e.vx, e.vy, e.radius, 0], 0, Math.min(horizon, 40), e.contact, 26, 0);
  }
  const { attack } = e;
  if (!attack || !reads) return;
  if (attack.kind === 'charge') charge(f, hz, e);
  if (attack.kind === 'fire') {
    if (attack.stamp && e.launchIn !== null) {
      const at = e.launchIn - dd + 1;
      if (at >= 1)
        addMover(hz, [x, y, 0, 0, attack.stamp.radius, at], at, at + 1, attack.stamp.damage, 8, 0);
    }
    volley(f, hz, e, x, y);
  }
}

function charge(f: Frame, hz: Hazards, e: SeenEnemy): void {
  const { attack } = e;
  if (attack?.kind !== 'charge') return;
  const s = attack.speed / 60;
  const { dd } = f;
  let x = e.x;
  let y = e.y;
  let dx: number;
  let dy: number;
  let left: number;
  let wait = 0;
  if (e.charge) {
    [dx, dy] = [e.charge.dirX, e.charge.dirY];
    const gone = Math.min(e.charge.left, s * dd);
    [x, y, left] = [x + dx * gone, y + dy * gone, e.charge.left - gone];
  } else if (e.lane && e.launchIn !== null) {
    // Its lane still follows where the mech goes, so it is a shot not yet fired: it runs wherever the mech stands when the lane locks.
    if (e.followFor - dd > 0 && e.launchIn - dd > 0 && hz.coming.length < 160) {
      hz.coming.push({
        mx: x,
        my: y,
        reach: 0,
        off: e.skew,
        ts: e.launchIn - dd,
        speed: s,
        r: e.radius,
        w: 24,
        fly: attack.distance / s,
        follow: e.followFor - dd,
        lockX: e.aimX,
        lockY: e.aimY,
        locked: false,
      });
      return;
    }
    [dx, dy, left, wait] = [
      Math.cos(e.lane.angle),
      Math.sin(e.lane.angle),
      e.lane.length,
      e.launchIn - dd,
    ];
    // Already under way, unseen: it has gone part of the way.
    if (wait < 0)
      [x, y, left, wait] = [x + dx * s * -wait, y + dy * s * -wait, left - s * -wait, 0];
  } else return;
  if (left <= 0) return;
  const run = left / s;
  addMover(
    hz,
    [x, y, dx * s, dy * s, e.radius, wait],
    wait,
    wait + run,
    attack.contactDamage,
    24,
    0,
  );
  // Then it stands where it stopped.
  addMover(
    hz,
    [x + dx * left, y + dy * left, 0, 0, e.radius, wait + run],
    wait + run,
    wait + run + 40,
    attack.contactDamage,
    24,
    0,
  );
}

function volley(f: Frame, hz: Hazards, e: SeenEnemy, x: number, y: number): void {
  const { pattern } = e;
  if (!pattern || pattern.lob || pattern.wall || pattern.aim === 'random') return;
  if (e.attack?.kind !== 'fire' || e.attack.origin === 'edges') return;
  const { dd, px, py, reach } = f;
  const speed = (pattern.speed * f.pace) / 60;
  const life = pattern.lifeMs === undefined ? Infinity : (pattern.lifeMs * 60) / 1000;
  const fly = Math.min(
    life,
    pattern.range === undefined ? Infinity : pattern.range / Math.max(1e-6, speed),
  );
  // One that turns by itself fires along where it faces then, not at you.
  const turning = e.turn !== 0 && pattern.aim === 'fixed';
  const locked = turning || (e.followFor < 1e8 && e.followFor - dd <= 0);
  const dist = Math.hypot(px - x, py - y);
  const total = pattern.volleys;
  for (let k = 0; k < e.due.length; k++) {
    const ts = e.due[k] - dd;
    if (ts > 80) break;
    const volleyNo = total - e.due.length + k;
    const turn = (pattern.spinDegPerSec * volleyNo * pattern.volleyIntervalMs) / 1000;
    const spin = ((pattern.mirror && volleyNo % 2 === 1 ? -turn : turn) * Math.PI) / 180;
    for (let i = 0; i < pattern.bulletsPerVolley; i++) {
      const off = spreadOffset(pattern, i) + spin + e.skew;
      const gap = Math.abs(Math.atan2(Math.sin(off), Math.cos(off)));
      // Only bullets that could cross the ground the mech can reach: its aim moves a little.
      const heading = turning ? e.facing + e.turn * e.due[k] : Math.atan2(e.aimY - y, e.aimX - x);
      if (locked) {
        const h = heading + off;
        const [ux, uy] = [Math.cos(h), Math.sin(h)];
        const along = (px - x) * ux + (py - y) * uy;
        const aside = Math.abs((px - x) * uy - (py - y) * ux);
        if (along < -reach || aside > reach + pattern.bulletRadius + 30) continue;
      } else if (gap > Math.PI / 2 || Math.sin(gap) * dist > reach + pattern.bulletRadius + 30) {
        continue;
      }
      if (hz.coming.length >= 160) return;
      hz.coming.push({
        mx: x,
        my: y,
        reach: pattern.speed === 0 ? 0 : e.radius,
        off,
        ts,
        speed,
        r: pattern.bulletRadius,
        w: pattern.damage,
        fly,
        follow: e.followFor - dd,
        lockX: turning ? x + Math.cos(heading) * 100 : e.aimX,
        lockY: turning ? y + Math.sin(heading) * 100 : e.aimY,
        locked,
      });
    }
  }
}

/** What a shell lets fly where it lands: a pattern fired once, aimed the way the shell went. */
function burst(f: Frame, hz: Hazards, s: Seen['shells'][number], at: number): void {
  const p = s.burst!;
  if (p.lob || p.wall) return;
  const speed = (p.speed * f.pace) / 60;
  const fly = Math.min(
    p.lifeMs === undefined ? Infinity : (p.lifeMs * 60) / 1000,
    p.range === undefined ? Infinity : p.range / Math.max(1e-6, speed),
  );
  for (let i = 0; i < p.bulletsPerVolley && hz.coming.length < 160; i++) {
    const off = spreadOffset(p, i);
    hz.coming.push({
      mx: s.x,
      my: s.y,
      reach: 0,
      off,
      ts: at,
      speed,
      r: p.bulletRadius,
      w: p.damage,
      fly,
      follow: 0,
      lockX: s.x + Math.cos(s.heading) * 100,
      lockY: s.y + Math.sin(s.heading) * 100,
      locked: true,
    });
  }
}
