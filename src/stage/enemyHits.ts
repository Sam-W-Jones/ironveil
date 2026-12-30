import { Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import type { Enemy } from '../sim/enemies';
import type { EnemyBody } from './enemyBody';
import { HitFlash, type ShotWatch } from './hits';
import { lookMaker } from './looks';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';
import { place } from './space';
import type { SparkBurst } from './sparks';

const at = new Vector3();
const way = new Vector3();

/** The light of a hit comes from a little above the shot, or nothing you can see from up here would face it. */
const FROM_ABOVE = 0.6;
/** How far out from its middle a shot is seen to land, as a share of its radius: a body is narrower than its circle. */
const SKIN_DEEP = 0.72;
/** How long a plate's flash lasts, beside a body's. */
const PLATE_TIME = 1.5;

/** Where a shot landed, and the seconds left of its glow. */
interface Impact {
  angle: number;
  out: number;
  left: number;
}

/**
 * What your hits do to the look of one enemy (plan, Phase 7). Each throws
 * sparks and leaves a small glow where it landed. Now and then, one also
 * lights the body's edges and the plates that face it: never so often that
 * steady fire keeps it lit. What its plate stops does the same to the plate.
 */
export class EnemyHits {
  private readonly body = new HitFlash();
  private readonly plate = new HitFlash();
  private readonly impact: Impact = { angle: 0, out: 0, left: 0 };

  /** Shows the hits of the last `passed` steps, on a body whose middle is drawn at (x, y). */
  show(
    enemy: Enemy,
    body: EnemyBody,
    passed: number,
    x: number,
    y: number,
    shots: ShotWatch,
    moment: Moment,
  ): void {
    const { world, tuning, dt } = moment;
    const { husk: look, hits } = tuning;
    const { sinceHit, sincePlateHit } = enemy;
    // A hit in any step since the last frame, however many frames a step is drawn in.
    const struck = sinceHit !== null && sinceHit < passed;
    const stopped = sincePlateHit !== null && sincePlateHit < passed;
    if (struck || stopped) {
      const angle = shots.wayTo(enemy, passed, world.player);
      this.land(enemy, angle, struck ? SKIN_DEEP : 1, moment);
      way.set(Math.cos(angle), FROM_ABOVE, Math.sin(angle)).normalize();
      const lit = struck ? body.skins : [];
      for (const skin of lit) skin.setStruckFrom(way);
      if (stopped) body.plate?.setStruckFrom(way);
    }
    this.glow(x, y, dt, moment);
    const most = enemy.def.rank === 'boss' ? hits.bossFlash : hits.flash;
    const { tick } = world;
    const flash = this.body.strength(sinceHit, tick, look.hitFlashMs, hits.gapMs) * most;
    const plateMs = look.hitFlashMs * PLATE_TIME;
    const plate = this.plate.strength(sincePlateHit, tick, plateMs, hits.gapMs) * hits.flash;
    for (const skin of body.skins) {
      skin.setFlashColour(look.hitColor, 1.5);
      skin.flash = 0;
      skin.struck = flash;
    }
    if (body.plate) body.plate.struck = plate;
  }

  /** Throws the sparks of a hit back the way it came. */
  private land({ x, y, def }: Enemy, angle: number, out: number, moment: Moment): void {
    const { dt, tuning, space, marks } = moment;
    if (dt <= 0) return;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    this.impact.angle = angle;
    this.impact.out = def.radius * out;
    this.impact.left = tuning.hits.glowMs / 1000;
    place(at, space, x + cos * this.impact.out, y + sin * this.impact.out, space.plane);
    way.set(cos, 0.4, sin);
    marks.throw(at, hitSparks(tuning.sparks, way));
  }

  private glow(x: number, y: number, dt: number, { tuning, space, marks }: Moment): void {
    const { impact } = this;
    const { glowPx, glowMs } = tuning.hits;
    // A hit throws its sparks with the flashes off, but no light.
    if (impact.left <= 0 || tuning.husk.hitFlashMs <= 0) return;
    const share = impact.left / (glowMs / 1000);
    impact.left -= dt;
    const [cos, sin] = [Math.cos(impact.angle), Math.sin(impact.angle)];
    place(at, space, x + cos * impact.out, y + sin * impact.out, space.plane);
    const { halo, heart } = glowLooks(tuning);
    marks.inAir(at, glowPx * (1.3 - 0.3 * share), halo, share);
    marks.inAir(at, glowPx * 0.4, heart, share);
  }
}

/** The sparks a hit throws `along` the way it came. */
export const hitSparks = (look: Tuning['sparks'], along: Vector3): SparkBurst => ({
  count: look.hit,
  along,
  spread: 0.7,
  speed: look.speed,
  life: look.lifeMs / 1000,
  width: look.size,
  colour: look.flashColor,
  strength: 2.4,
});

const glowLooks: (tuning: Tuning) => { halo: MarkLook; heart: MarkLook } = lookMaker(
  ({ sparks }) => sparks.hotColor,
  ({ sparks }) => ({
    halo: { colour: markColour(sparks.hotColor, 1), alpha: 0.8, soft: 1, light: 1 },
    // Orange to its middle: a small pale dot is your hitbox, and nothing else.
    heart: { colour: markColour(sparks.hotColor, 1.1), alpha: 0.9, soft: 0.8, light: 0.5 },
  }),
);
