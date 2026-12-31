import { Vector3 } from 'three';
import type { Point } from '../data/schemas';
import { pointedAt } from '../sim/exchange';
import type { Sink } from '../sim/sinks';
import { GEAR_SLOTS, perSlot } from '../sim/slots';
import { stepsIn } from '../sim/time';
import { ringOf } from './looks';
import type { Moment } from './moment';
import { drawCover, drawReady } from './reliefMarks';
import { Bursts, tailOf, TAILS, Watch, type StrangeLooks } from './strangeLooks';
import { place } from './space';

const at = new Vector3();
const TAU = Math.PI * 2;

/** The arms of the whirl round a point that draws things in, and how many rims each has on their way. */
const ARMS = 3;
const RIMS = 3;
/** The most of what it holds that is shown, packed in its middle. */
const SHOWN = 48;
/** The turn between one held bullet and the next, so that they pack as seeds do. */
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/**
 * What your strange arms and back parts put out in the room: the rings your
 * shots go round in, the place at the wall where others begin, a point that
 * draws things in, and the two ends of a change of places.
 */
export class StrangeThings {
  private readonly bursts = new Bursts();
  private readonly letGo = new Watch();
  private readonly swapped = new Watch();
  private readonly volleys = perSlot(() => new Watch());
  /** The points open when it last drew, for the one that has just gone. */
  private open: readonly { readonly at: Point; readonly sink: Sink }[] = [];

  draw(x: number, y: number, moment: Moment, looks: StrangeLooks): void {
    this.rings(moment, looks);
    this.fromWalls(moment, looks);
    this.sinks(moment, looks);
    this.swaps(x, y, moment, looks);
    this.bursts.draw(moment, looks);
  }

  /** A ring under each round of shots that circle you, and each mech across the room. */
  private rings({ world, marks, tuning, alpha }: Moment, { edge }: StrangeLooks): void {
    const { playerBullets: store, player } = world;
    const drawn = new Set<number>();
    for (let i = 0; i < store.count; i++) {
      const radius = store.orbit[i];
      const who = store.centre[i];
      if (radius === 0 || drawn.has(radius * 8 + who)) continue;
      drawn.add(radius * 8 + who);
      const centre = who === 0 ? player : player.strange.doubles[who - 1];
      if (!centre) continue;
      const x = centre.prevX + (centre.x - centre.prevX) * alpha;
      const y = centre.prevY + (centre.y - centre.prevY) * alpha;
      const ring = ringOf(edge, 2.2, radius);
      marks.onPlane(x, y, radius, ring, tuning.strangeLook.orbitRing);
    }
  }

  /** A flash at the wall where each shot of a volley that comes back to you begins, and a tail on each that is on its way. */
  private fromWalls(moment: Moment, looks: StrangeLooks): void {
    const { world, stats } = moment;
    const { tally, content, player, playerBullets: store } = world;
    let coming = false;
    for (const slot of GEAR_SLOTS) {
      const pattern = content.patterns.get(stats.guns[slot]?.patternId ?? '');
      const fired = this.volleys[slot].rose(tally.armShots[slot]);
      if (pattern?.begins?.at !== 'wall') continue;
      coming = true;
      if (!fired) continue;
      const newest = Math.min(store.count, pattern.bulletsPerVolley);
      for (let i = store.count - newest; i < store.count; i++) {
        this.bursts.add(store.prevX[i], store.prevY[i], pattern.bulletRadius * 6);
      }
    }
    for (let i = 0; coming && i < Math.min(TAILS, store.count); i++) {
      // Another arm's shots fly away from you, and have none.
      const far = { x: player.x - store.x[i], y: player.y - store.y[i] };
      const speed = Math.hypot(store.vx[i], store.vy[i]);
      const toYou =
        store.vx[i] * far.x + store.vy[i] * far.y > 0.8 * speed * Math.hypot(far.x, far.y);
      if (toYou && store.orbit[i] === 0) tailOf(i, moment, looks, player);
    }
  }

  private sinks(moment: Moment, looks: StrangeLooks): void {
    const { world, alpha } = moment;
    const { sinks, tally } = world;
    if (this.letGo.rose(tally.strange.letsGo)) {
      for (const { at: point, sink } of this.open) {
        if (!sinks.includes(sink)) this.bursts.add(point.x, point.y, sink.settings.letGo.radius);
      }
    }
    this.open = sinks.map((sink) => ({ at: { x: sink.x, y: sink.y }, sink }));
    for (const sink of sinks) {
      const x = sink.prevX + (sink.x - sink.prevX) * alpha;
      const y = sink.prevY + (sink.y - sink.prevY) * alpha;
      if (sink.flight > 0) this.thrown(x, y, moment, looks);
      else this.sink(sink, x, y, moment, looks);
    }
  }

  private thrown(x: number, y: number, { marks, space }: Moment, looks: StrangeLooks): void {
    const { dark, edge, light } = looks;
    place(at, space, x, y, space.plane);
    marks.light(x, y, 60, light, 0.7);
    marks.onPlane(x, y, 9, dark, 1);
    marks.onPlane(x, y, 11, ringOf(edge, 2.5, 11), 1);
  }

  /** Everything on its way in: rims that shrink as they go round, all bent the one way, and in the middle what it holds. */
  private sink(sink: Sink, x: number, y: number, moment: Moment, looks: StrangeLooks): void {
    const { marks, time, alpha } = moment;
    const { dark, edge, fill, light, bright } = looks;
    const { radius } = sink.settings;
    const age = sink.age + alpha;
    const opening = Math.min(1, age / 10);
    // It draws itself together in its last quarter second.
    const last = Math.min(1, Math.max(0, (sink.steps - age) / 15));
    marks.light(x, y, radius, light, 0.35 * opening);
    marks.onPlane(x, y, radius * opening, ringOf(edge, 1.5, radius * opening), 0.3);
    for (let rim = 0; rim < RIMS; rim++) {
      const share = (time * 0.9 + rim / RIMS) % 1;
      const far = 20 + (radius * opening - 20) * (1 - share) ** 1.5;
      for (let arm = 0; arm < ARMS; arm++) {
        const angle = (arm / ARMS) * TAU - time * 2 - share * 3.4;
        marks.arc(x, y, angle, 0.62, far, ringOf(edge, 1.5 + 3 * share, far), 0.75 * share);
      }
    }
    const heart = (14 + 0.24 * sink.held.length) * opening * (0.55 + 0.45 * last);
    marks.onPlane(x, y, heart * 2.2, fill, 0.6);
    marks.onPlane(x, y, heart, dark, 1);
    marks.onPlane(x, y, heart, ringOf(edge, 2.5, heart), 1);
    const shown = Math.min(SHOWN, sink.held.length);
    for (let i = 0; i < shown; i++) {
      const angle = i * GOLDEN + time * 3;
      const far = heart * 0.8 * Math.sqrt((i + 0.5) / Math.max(12, shown));
      marks.onPlane(x + Math.cos(angle) * far, y + Math.sin(angle) * far, 2.6, bright, 0.9);
    }
    // The bursts it holds go round outside its heart, too large for it, and faster as it draws together.
    const { bursts } = sink;
    bursts.forEach((_, i) => {
      const angle = (i / bursts.length) * TAU + time * (3 + 5 * (1 - last));
      const far = heart * 1.7;
      const [atX, atY] = [x + Math.cos(angle) * far, y + Math.sin(angle) * far];
      marks.onPlane(atX, atY, 5.5, bright, 1);
      marks.arc(x, y, angle - 0.3, 0.3, far, ringOf(edge, 3, far), 0.8);
    });
  }

  /** Round the one you would change places with, corners; and once you have, a ring at each end and the way between. */
  private swaps(x: number, y: number, moment: Moment, looks: StrangeLooks): void {
    const { world, stats, marks, tuning, alpha } = moment;
    const { edge, streak } = looks;
    const { strange } = world.player;
    const { left, aimAt } = strange;
    if (this.swapped.rose(world.tally.strange.exchanges) && left) {
      this.bursts.add(left.x, left.y, 56);
      this.bursts.add(x, y, 56);
    }
    const lasts = stepsIn(tuning.strangeLook.burstMs);
    if (left && left.age < lasts) {
      const share = 1 - (left.age + alpha) / lasts;
      const angle = Math.atan2(left.y - y, left.x - x);
      const far = Math.hypot(left.x - x, left.y - y);
      // Two lines side by side, one each way.
      for (const side of [-1, 1]) {
        const fromX = x - Math.sin(angle) * 7 * side;
        const fromY = y + Math.cos(angle) * 7 * side;
        marks.band(fromX, fromY, angle, far, 7 * share, streak, share);
      }
    }
    for (const slot of GEAR_SLOTS) {
      const settings = stats.backs[slot].exchange;
      const { age } = strange.exchanges[slot];
      const ready = settings && (age === null || age >= stepsIn(settings.cooldownMs));
      const over = settings?.relief && strange.doubles.at(0);
      if (over) {
        drawCover(over, moment, looks);
        if (!ready) continue;
        drawReady(over, moment, looks);
        return;
      }
      const enemy = ready && aimAt && pointedAt(world, aimAt, settings.reachPx);
      if (!enemy) continue;
      const atX = enemy.prevX + (enemy.x - enemy.prevX) * alpha;
      const atY = enemy.prevY + (enemy.y - enemy.prevY) * alpha;
      const radius = enemy.def.radius + 13;
      for (let i = 0; i < 4; i++) {
        const angle = Math.PI / 4 + (i * Math.PI) / 2;
        marks.arc(atX, atY, angle, 0.34, radius, ringOf(edge, 3, radius), 0.8);
      }
      return;
    }
  }
}
