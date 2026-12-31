import { Group, Mesh, MeshStandardMaterial, OctahedronGeometry, Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import type { Shell } from '../sim/shells';
import { SHADOW } from './fightMarks';
import { lookMaker, ringOf } from './looks';
import { markColour, type MarkLook } from './marks';
import type { Moment } from './moment';
import { scorchShell } from './scarWatch';
import { place } from './space';
import type { SparkBurst } from './sparks';
import type { Telegraphs } from './telegraphs';
import { hotLooks } from './tone';

/** How big a shell is drawn, in pixels from its middle to its nose. */
const SIZE = 7;
/** How long the light of a landing lasts, in seconds. */
const FLASH = 0.28;

const at = new Vector3();
const before = new Vector3();
const way = new Vector3();
const UP = new Vector3(0, 1, 0);

/** Where one came down, a moment ago. */
interface Landing {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly mine: boolean;
  age: number;
}

/**
 * Lobbed shells: each one flying over the room, and the circle where it will
 * land, filling as it comes. The circle of one an enemy fired is amber, like
 * every other warning; your own is your bullets' cyan, and so is the edge of its
 * blast.
 */
export class ShellActors {
  readonly root = new Group();
  private readonly geometry = new OctahedronGeometry(1).scale(0.62, 0.62, 1.5);
  private readonly material = new MeshStandardMaterial({
    color: '#6d6a66',
    metalness: 0.7,
    roughness: 0.45,
  });
  private readonly spare: Mesh[] = [];
  private readonly shown = new Map<Shell, Mesh>();
  private readonly landings: Landing[] = [];
  private readonly looks = hotLooks();
  private readonly own = ownLook();

  constructor(private readonly telegraphs: Telegraphs) {}

  draw(moment: Moment): void {
    const { world, alpha, marks, staging } = moment;
    // In a scene they would hang in the air, each over its circle.
    const back = staging?.back ?? 1;
    this.root.visible = back > 0;
    for (const [shell, mesh] of this.shown) {
      if (world.shells.includes(shell)) continue;
      this.shown.delete(shell);
      mesh.visible = false;
      this.spare.push(mesh);
      // Gone early when a fight is won, a new phase begins or the room changes.
      if (shell.age >= shell.steps) this.land(shell, moment);
    }
    for (const shell of world.shells) {
      const mesh = this.shown.get(shell) ?? this.take(shell);
      const age = shell.prevAge + (shell.age - shell.prevAge) * alpha;
      marks.faded(back, () => this.fly(shell, mesh, Math.min(1, age / shell.steps), moment));
    }
    this.flash(moment);
  }

  private take(shell: Shell): Mesh {
    const mesh = this.spare.pop() ?? new Mesh(this.geometry, this.material);
    mesh.scale.setScalar(SIZE);
    mesh.visible = true;
    this.root.add(mesh);
    this.shown.set(shell, mesh);
    return mesh;
  }

  private fly(shell: Shell, mesh: Mesh, share: number, moment: Moment): void {
    const { marks, tuning, space } = moment;
    const { x0, y0, x1, y1, radius, side } = shell;
    if (side === 'enemy') {
      this.telegraphs.circle(x1, y1, radius, share, moment);
    } else {
      const look = this.own(tuning);
      marks.onPlane(x1, y1, radius, ringOf(look, 1.5, radius), 0.5);
      marks.onPlane(x1, y1, radius * share, ringOf(look, 1.5, radius * share), 0.5);
    }
    // One that comes straight down, as a stamp does, is only its landing.
    const flies = Math.hypot(x1 - x0, y1 - y0) > 1;
    mesh.visible = flies;
    if (!flies) return;
    const point = (out: Vector3, s: number): Vector3 => {
      const rise = 4 * s * (1 - s) * tuning.telegraph.shellRise;
      return place(out, space, x0 + (x1 - x0) * s, y0 + (y1 - y0) * s, space.plane + rise);
    };
    point(before, Math.max(0, share - 0.03));
    point(at, share);
    mesh.position.copy(at);
    way.copy(at).sub(before);
    if (way.lengthSq() < 1e-4) way.copy(UP);
    mesh.lookAt(before.copy(at).add(way));
    marks.onFloor(at.x, y0 + (y1 - y0) * share, SIZE * 1.6, SHADOW);
    marks.jet(at, way.normalize().negate(), 26, 9, this.looks(tuning).flame, 0.8);
  }

  private land({ x1: x, y1: y, radius, side }: Shell, { marks, tuning, space, dt }: Moment): void {
    if (dt <= 0) return;
    scorchShell(marks.scars, tuning, x, y, radius);
    this.landings.push({ x, y, radius, mine: side === 'player', age: 0 });
    place(at, space, x, y, 4);
    marks.throw(at, landingSparks(tuning.sparks));
  }

  /** The light of each landing, spreading to the edge of what it hurt. */
  private flash({ marks, tuning, space, dt }: Moment): void {
    const { flame, pool, core } = this.looks(tuning);
    for (let i = this.landings.length - 1; i >= 0; i--) {
      const landing = this.landings[i];
      const share = landing.age / FLASH;
      if (share >= 1) {
        this.landings.splice(i, 1);
        continue;
      }
      const { x, y, radius, mine } = landing;
      const fade = (1 - share) ** 2;
      const reach = radius * (0.35 + 0.65 * Math.sqrt(share));
      const edge = mine ? this.own(tuning) : flame;
      marks.onPlane(x, y, reach, ringOf(edge, 7 * (1 - share), reach), fade);
      place(at, space, x, y, space.plane * 0.4);
      marks.inAir(at, radius * 0.7, flame, fade * 0.8);
      marks.inAir(at, radius * 0.3, core, fade * fade);
      marks.light(x, y, radius * 2.2, pool, 1 - share);
      landing.age += dt;
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}

/** The circle of your own shell. */
const ownLook = (): ((tuning: Tuning) => MarkLook) =>
  lookMaker(
    ({ bullets }) => bullets.playerColor,
    ({ bullets }) => ({ colour: markColour(bullets.playerColor, 1), alpha: 0.8, light: 0.6 }),
  );

const landingSparks = (look: Tuning['sparks']): SparkBurst => ({
  count: look.death,
  along: UP,
  spread: 0.9,
  speed: look.speed * 1.2,
  life: look.lifeMs / 1000,
  width: look.size,
  colour: look.hotColor,
  strength: 3,
});
