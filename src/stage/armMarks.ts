import type { Tuning } from '../config/tuning';
import type { Point } from '../data/schemas';
import { isDown } from '../sim/armour';
import { dashShare } from '../sim/dash';
import type { Enemy } from '../sim/enemy';
import { isGrinding } from '../sim/grind';
import { makerOf } from '../sim/makers';
import { paintedBy } from '../sim/paint';
import { hurtId } from '../sim/pair';
import { GEAR_SLOTS, type GearSlot } from '../sim/slots';
import { stepsIn } from '../sim/time';
import type { World } from '../sim/world';
import { flashStrength } from './effects';
import { lookMaker, ringOf } from './looks';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';
import { ReadyMarks } from './readyMarks';
import { AimMarks } from './aimMarks';
import { ShotMarks } from './shotMarks';

/** The bullets of yours that lie still are drawn this much wider on the floor than they are. */
const WAITING = 1.9;

/**
 * What the arms with something to show beyond a muzzle flash do, in your
 * bullets' colour so that none of it looks like something to keep away from:
 * barrels grinding, the mark of a painting gun, the streak of a lunge, the
 * blast that throws you back, the wedge a shield rams with, and your bullets
 * lying in wait. The bullets themselves are in shotMarks.ts, beams in
 * beamMarks.ts, and a slow arm coming ready in readyMarks.ts
 * and aimMarks.ts.
 */
export class ArmMarks {
  private readonly looks = armLooks();
  private readonly shots = new ShotMarks();
  private readonly ready = new ReadyMarks();
  private readonly aimed = new AimMarks();

  draw(moment: Moment, x: number, y: number): void {
    const { world, stats, marks, tuning, time, alpha } = moment;
    const { player } = world;
    const { edge, light, flame } = this.looks(tuning);
    const { gear } = tuning;
    const down = isDown(player.armour);
    for (const slot of GEAR_SLOTS) {
      const settings = stats.guns[slot];
      const gun = player.weapon.guns[slot];
      if (!settings || down) continue;
      const { grind, shield, untouchedMs } = settings;
      if (grind && isGrinding(gun.spin, grind)) {
        // Three blades of light turn in the arc, and flare when a bullet is ground.
        const struck = flashStrength(gun.sinceShot, gear.grindMs);
        const { radius, half } = grind;
        marks.arc(x, y, player.aim, half, radius, light, 0.1 + 0.3 * struck);
        for (let k = 0; k < 3; k++) {
          const turn = (((time * 5 + k / 3) % 1) * 2 - 1) * half;
          marks.band(x, y, player.aim + turn, radius, 3 + 2 * struck, edge, 0.5 + 0.5 * struck);
        }
        marks.arc(x, y, player.aim, half, radius, ringOf(edge, 2 + 3 * struck, radius), 0.7);
      }
      if (shield?.ram && gun.up && dashShare(player.dash, stats.dash) > 0) {
        const reach = shield.radius + shield.ram.reach;
        marks.arc(x, y, player.aim, shield.half, reach, light, 0.5);
        marks.arc(x, y, player.aim, shield.half, reach, ringOf(flame, 5, reach), 0.9);
      }
      if (untouchedMs !== undefined && gun.sinceShot !== null) {
        const left = 1 - (gun.sinceShot + alpha) / Math.max(1, stepsIn(gear.streakMs));
        if (left > 0) this.lunged(left, x, y, moment);
      }
      // A beam has a flash of its own.
      const beams = world.content.patterns.get(settings.patternId ?? '')?.ray !== undefined;
      if ((settings.kick ?? 0) > 0 && gun.sinceShot !== null && !beams) {
        this.kicked((gun.sinceShot + alpha) / stepsIn(gear.streakMs), gun.shotAngle, x, y, moment);
      }
      if (settings.paint) this.painted(slot, x, y, moment);
      if (settings.auto?.sent && gun.post) this.sentOut(gun.post, x, y, moment);
    }
    this.shots.draw(x, y, moment);
    this.ready.draw(x, y, moment);
    this.aimed.draw(moment);
    this.waiting(moment);
  }

  /** The streaks behind a cut that carries you: a long one from your middle, and one from each shoulder. */
  private lunged(left: number, x: number, y: number, { world, marks, tuning }: Moment): void {
    const { flame, line } = this.looks(tuning);
    const { aim } = world.player;
    const length = tuning.gear.streakLength * left;
    for (const [side, share] of [
      [0, 1],
      [-13, 0.7],
      [13, 0.7],
    ]) {
      const [atX, atY] = [x - Math.sin(aim) * side, y + Math.cos(aim) * side];
      marks.band(atX, atY, aim + Math.PI, length * share, 11 * left, flame, left);
      marks.band(atX, atY, aim + Math.PI, length * share, 3, line, left);
    }
  }

  /** The blast of a gun that throws you: a cone ahead of it, and two lines your feet leave on the floor. */
  private kicked(share: number, angle: number, x: number, y: number, moment: Moment): void {
    if (share >= 1) return;
    const { marks, tuning } = moment;
    const { edge, flame, line } = this.looks(tuning);
    const { kickReach } = tuning.gear;
    const left = 1 - share;
    const reach = kickReach * (0.55 + 0.45 * Math.sqrt(share));
    marks.arc(x, y, angle, 0.5, reach, flame, left);
    marks.arc(x, y, angle, 0.5, reach, ringOf(edge, 6 * left, reach), left);
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const far = kickReach * Math.min(1, share * 3);
    for (const side of [-10, 10]) {
      const [atX, atY] = [-side * sin, side * cos];
      marks.floorLine(x, y, atX, atY, atX + cos * far, atY + sin * far, 4, line, 0.8 * left);
    }
  }

  /** A thread from the mech to a drone it sent out, with beads that run along it, and a ring round the drone. */
  private sentOut(post: Point, x: number, y: number, { marks, tuning, time }: Moment): void {
    const { edge, light, line } = this.looks(tuning);
    const [dx, dy] = [post.x - x, post.y - y];
    const far = Math.hypot(dx, dy);
    if (far < 40) return;
    const way = Math.atan2(dy, dx);
    marks.band(x, y, way, far, 1.5, line, 0.4);
    for (let k = 0; k < 3; k++) {
      const share = (time * 1.5 + k / 3) % 1;
      marks.onPlane(x + dx * share, y + dy * share, 5, light, 0.9);
    }
    marks.onPlane(post.x, post.y, 22, ringOf(edge, 2, 22), 0.8);
    marks.onPlane(post.x, post.y, 30, light, 0.4);
  }

  /**
   * A mark on each enemy a painting gun has marked: a ring that turns, and a
   * line from the mech. The ring stays on it until its missile is there.
   */
  private painted(slot: GearSlot, x: number, y: number, moment: Moment): void {
    const { world, marks, tuning, time, alpha } = moment;
    const { edge, light, line } = this.looks(tuning);
    const { markPad } = tuning.gear;
    const held = paintedBy(world, slot);
    for (const [k, enemy] of [...held, ...soughtBy(world, slot, held)].entries()) {
      const atX = enemy.prevX + (enemy.x - enemy.prevX) * alpha;
      const atY = enemy.prevY + (enemy.y - enemy.prevY) * alpha;
      const reach = enemy.def.radius + markPad;
      const beat = 0.75 + 0.25 * Math.sin(time * 9 + k);
      marks.onPlane(atX, atY, reach * 1.25, ringOf(edge, 2, reach * 1.25), beat);
      marks.onPlane(atX, atY, reach, light, 0.3 * beat);
      // Four ticks that turn about it, so that a mark reads as a sight and not as a hit.
      for (let t = 0; t < 4; t++) {
        const angle = time * 1.6 + (t * Math.PI) / 2;
        const [cos, sin] = [Math.cos(angle) * reach * 0.8, Math.sin(angle) * reach * 0.8];
        marks.band(atX + cos, atY + sin, angle, reach * 0.7, 2.5, line, beat);
      }
      const far = Math.hypot(atX - x, atY - y) - reach;
      if (k >= held.length || far < 1) continue;
      marks.band(x, y, Math.atan2(atY - y, atX - x), far, 1.5, line, 0.45);
    }
  }

  /** Your bullets that lie still: a ring on the floor under each, breathing, so that a mine reads as one. */
  private waiting({ world, marks, tuning, time }: Moment): void {
    const { edge, light } = this.looks(tuning);
    const { playerBullets: bullets } = world;
    for (let i = 0; i < bullets.count; i++) {
      if (bullets.vx[i] !== 0 || bullets.vy[i] !== 0 || bullets.radius[i] < 8) continue;
      const reach = bullets.radius[i] * WAITING * (1 + 0.12 * Math.sin(time * 6 + i));
      marks.onFloor(bullets.x[i], bullets.y[i], reach, ringOf(edge, 1.6, reach), 0.9);
      marks.light(bullets.x[i], bullets.y[i], reach * 1.8, light, 0.5);
    }
  }
}

/** The enemies that missiles of a painting gun are on their way to, but for those it has marked again. */
function soughtBy(world: World, slot: GearSlot, held: readonly Enemy[]): Enemy[] {
  const { playerBullets: store, enemies } = world;
  const ids = new Set<number>();
  for (let i = 0; i < store.count; i++) {
    if (store.seeks[i] > 0 && makerOf(store, i) === slot) ids.add(store.seeks[i] - 1);
  }
  return enemies.filter((enemy) => ids.has(hurtId(enemy)) && !held.includes(enemy));
}

interface ArmLooks {
  readonly edge: MarkLook;
  readonly light: MarkLook;
  readonly flame: MarkLook;
  /** A straight line of light. */
  readonly line: MarkLook;
}

const armLooks = (): ((tuning: Tuning) => ArmLooks) =>
  lookMaker(
    ({ bullets }) => bullets.playerColor,
    ({ bullets: { playerColor: colour } }) => ({
      edge: { colour: markColour(colour, 1.6), alpha: 0.9, light: 0.6 },
      light: { colour: markColour(colour, 1.2), alpha: 1, soft: 1 },
      flame: { colour: markColour(colour, 1.4), alpha: 1, soft: 1, light: 1 },
      line: { colour: markColour(colour, 1.4), alpha: 0.95, soft: 0.6, light: 0.6, band: true },
    }),
  );
