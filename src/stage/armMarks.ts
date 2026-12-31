import type { Tuning } from '../config/tuning';
import { isDown } from '../sim/armour';
import { dashShare } from '../sim/dash';
import { isGrinding } from '../sim/grind';
import { paintedBy } from '../sim/paint';
import { GEAR_SLOTS } from '../sim/slots';
import { stepsIn } from '../sim/time';
import { flashStrength } from './effects';
import { lookMaker, ringOf } from './looks';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';
/** The bullets of yours that lie still are drawn this much wider on the floor than they are. */
const WAITING = 1.9;

/**
 * What the arms with something to show beyond a muzzle flash do, in your
 * bullets' colour so that none of it looks like something to keep away from:
 * barrels grinding, the mark of a painting gun, the streak of a lunge, the
 * wedge a shield rams with, and your bullets lying in wait.
 */
export class ArmMarks {
  private readonly looks = armLooks();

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
        if (left > 0) {
          const length = gear.streakLength * left;
          marks.band(x, y, player.aim + Math.PI, length, 9 * left, flame, left);
          marks.band(x, y, player.aim + Math.PI, length * 0.7, 3, edge, left);
        }
      }
      if (settings.paint) this.painted(slot, x, y, moment);
    }
    this.waiting(moment);
  }

  /** A mark on each enemy a painting gun has marked: a ring that turns, and a thin line from the mech. */
  private painted(slot: (typeof GEAR_SLOTS)[number], x: number, y: number, moment: Moment): void {
    const { world, marks, tuning, time } = moment;
    const { edge, light } = this.looks(tuning);
    const { markPad } = tuning.gear;
    const painted = paintedBy(world, slot);
    for (let k = 0; k < painted.length; k++) {
      const enemy = painted[k]!;
      const reach = enemy.def.radius + markPad;
      const beat = 0.75 + 0.25 * Math.sin(time * 9 + k);
      marks.onPlane(enemy.x, enemy.y, reach * 1.25, ringOf(edge, 2, reach * 1.25), beat);
      marks.onPlane(enemy.x, enemy.y, reach, light, 0.3 * beat);
      // Four ticks that turn about it, so that a mark reads as a sight and not as a hit.
      for (let t = 0; t < 4; t++) {
        const angle = time * 1.6 + (t * Math.PI) / 2;
        const from = reach * 0.8;
        marks.band(
          enemy.x + Math.cos(angle) * from,
          enemy.y + Math.sin(angle) * from,
          angle,
          reach * 0.7,
          2.5,
          edge,
          beat,
        );
      }
      const dx = enemy.x - x;
      const dy = enemy.y - y;
      const far = Math.hypot(dx, dy);
      if (far > 1) marks.band(x, y, Math.atan2(dy, dx), far - reach, 1.2, edge, 0.28);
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

interface ArmLooks {
  readonly edge: MarkLook;
  readonly light: MarkLook;
  readonly flame: MarkLook;
}

const armLooks = (): ((tuning: Tuning) => ArmLooks) =>
  lookMaker(
    ({ bullets }) => bullets.playerColor,
    ({ bullets: { playerColor: colour } }) => ({
      edge: { colour: markColour(colour, 1.6), alpha: 0.9, light: 0.6 },
      light: { colour: markColour(colour, 1.2), alpha: 1, soft: 1 },
      flame: { colour: markColour(colour, 1.4), alpha: 1, soft: 1, light: 1 },
    }),
  );
