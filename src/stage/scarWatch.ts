import { Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import type { Blow } from '../sim/blows';
import type { Enemy } from '../sim/enemy';
import { hashOf, ImpactWatch } from './effects';
import type { Moment } from './moment';
import type { Scars } from './scars';
import { depthOf, place } from './space';
import type { SparkBurst } from './sparks';

/** The marks that stay, made from what the fight shows: where things landed, died and were struck. */

const at = new Vector3();
const way = new Vector3();
const UP = new Vector3(0, 1, 0);
/** How high a chip starts, as a share of the bullets' height: a shot meets the face of a block about there. */
const STRIKE_HEIGHT = 0.8;
/** How much further than a body's own radius its pieces may lie, as a multiple of it. */
const SCATTER = 1.4;
/** A body of this radius has pieces of the usual size; larger ones, larger pieces. */
const USUAL = 14;

/** A shell's scorch, where it came down. */
export function scorchShell(
  scars: Scars,
  { scars: look }: Tuning,
  x: number,
  y: number,
  radius: number,
): void {
  scars.scorch(x, y, radius * look.shellReach, look.shellDark);
}

/** Where a charge ended against something solid. */
export function scorchCharge(
  scars: Scars,
  { scars: look }: Tuning,
  x: number,
  y: number,
  radius: number,
): void {
  scars.scorch(x, y, radius * look.chargeReach, look.chargeDark);
}

/** What a heavy blow of yours does to the floor: one that comes down breaks it, and one that goes straight on tears chips along. */
export function scarBlow(moment: Moment, { kind, x, y, radius, angle }: Blow): void {
  const { marks, tuning, space, dt } = moment;
  const { scars: look } = tuning;
  const down = kind === 'ring' || kind === 'burst';
  if (down) marks.scars.scorch(x, y, radius * look.blowReach, look.blowDark, 0.1);
  else if (kind !== 'pile') return;
  if (dt <= 0 || look.blowChips <= 0) return;
  way.copy(UP);
  if (!down) way.set(Math.cos(angle), 0.45, depthOf(space, Math.sin(angle))).normalize();
  place(at, space, x, y, space.plane * 0.2);
  const spread = down ? 1.2 : 0.5;
  marks.throw(at, {
    ...chipBurst(look, way),
    ...{ count: look.blowChips, spread, speed: look.chipSpeed * 1.5, width: look.chipPx * 1.8 },
  });
}

/**
 * What a machine leaves where it died: a scorch, larger for a larger one and
 * largest for a boss, and a few plates and shards of itself in its paint.
 * An ordinary one also sends dull chips flying, which come down where the
 * pieces appear.
 */
export function scarMachine(
  moment: Moment,
  x: number,
  y: number,
  radius: number,
  paint: string,
  boss: boolean,
): void {
  const { scars } = moment.marks;
  const { scars: look } = moment.tuning;
  const reach = boss ? look.bossReach : look.deathReach;
  scars.scorch(x, y, radius * reach, boss ? look.bossDark : look.deathDark, 0.12);
  const times = boss ? look.bossPieces : 1;
  const size = look.plateSize * Math.min(2.2, Math.max(0.8, Math.sqrt(radius / USUAL)));
  const plates = Math.round(look.plates * times);
  const shards = Math.round(look.shards * times);
  for (let i = 0; i < plates + shards; i++) {
    const turn = hashOf(x, y, 20 + i) * Math.PI * 2;
    const far = radius * (0.5 + SCATTER * hashOf(x, y, 40 + i));
    const [px, py] = [x + Math.cos(turn) * far, y + Math.sin(turn) * far];
    if (!scars.open(px, py, size / 2)) continue;
    const wide = i < plates ? size : size * 0.7;
    scars.piece(
      px,
      py,
      wide * (0.7 + 0.5 * hashOf(px, py, 60)),
      paint,
      i < plates,
      0.15 + 0.3 * hashOf(px, py, 61),
    );
  }
  // A boss's own pieces fly as they are, and its burst has its sparks.
  if (!boss) throwChips(moment, x, y, plates + shards);
}

/** Dull chips thrown up from a machine's end, the colour of its paint's pieces. */
function throwChips(
  { tuning, space, marks, dt }: Moment,
  x: number,
  y: number,
  count: number,
): void {
  if (dt <= 0 || count <= 0) return;
  const { scars } = tuning;
  place(at, space, x, y, space.plane * 0.5);
  marks.throw(at, { ...chipBurst(scars, UP), count, spread: 1 });
}

/** The chips of a strike or a death: dull, and only covering. */
export const chipBurst = (look: Tuning['scars'], along: Vector3): SparkBurst => ({
  count: look.chips,
  along,
  spread: 0.8,
  speed: look.chipSpeed,
  life: look.chipLifeMs / 1000,
  width: look.chipPx,
  colour: look.chipColor,
  strength: look.chipStrength,
  light: 0,
});

/**
 * Takes each place a shot struck something solid, once: a few chips fly back
 * from it, and sometimes a pock or a little grit is left at the foot.
 */
export class Strikes {
  private readonly watch = new ImpactWatch();

  /** Draws what the impacts of the last steps do. */
  take(moment: Moment): void {
    const { world, tuning, space, marks, dt } = moment;
    const { scars: look } = tuning;
    this.watch.look(world.impacts, ({ x, y, angle, age }) => {
      // The clock jumped, as when a tab comes back: the chips would fly for no one.
      if (dt <= 0) return;
      way.set(-Math.cos(angle), 0.35, -Math.sin(angle));
      place(at, space, x, y, space.plane * STRIKE_HEIGHT);
      if (look.chips > 0) marks.throw(at, chipBurst(look, way));
      if (hashOf(x, y, world.tick - age) < look.pockChance) marks.scars.pock(x, y);
    });
  }
}

/** How near a body must be to something solid, beyond its own radius, to have ended a charge against it. */
const TOUCHING = 4;

/** Marks the spot where an enemy's charge ended, if it ended against a wall or cover. */
export function chargeEnded(moment: Moment, { x, y, def }: Pick<Enemy, 'x' | 'y' | 'def'>): void {
  const { arena } = moment.world;
  let nearest = Number.POSITIVE_INFINITY;
  let [hitX, hitY] = [x, y];
  for (const block of [...arena.walls, ...arena.cover]) {
    const cx = Math.min(Math.max(x, block.x), block.x + block.w);
    const cy = Math.min(Math.max(y, block.y), block.y + block.h);
    const gap = Math.hypot(cx - x, cy - y);
    if (gap < nearest) [nearest, hitX, hitY] = [gap, cx, cy];
  }
  if (nearest > def.radius + TOUCHING) return;
  scorchCharge(moment.marks.scars, moment.tuning, hitX, hitY, def.radius);
}
