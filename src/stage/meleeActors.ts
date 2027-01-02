import {
  TorusGeometry,
  DynamicDrawUsage,
  Euler,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
} from 'three';
import type { Mech } from '../models/mech';
import { LOOSE_HOOK, LOOSE_WEIGHT, WEIGHT_RADIUS } from '../models/forms/loose';
import { Part, type PartModel } from '../models/part';
import { isDown } from '../sim/armour';
import { readyShare } from '../sim/weapon';
import { GEAR_SLOTS, type GearSlot } from '../sim/slots';
import { lookMaker } from './looks';
import { markColour } from './marks';
import type { Moment } from './moment';
import { place, yawOf } from './space';
import { MODEL_SLOT } from './wear';

/** The most links that are drawn, for every chain together. */
const MOST_LINKS = 110;
/** How far a pile driver's ram is drawn back, and stands out after a blow, in model units, for how many steps, and in how many clicks it comes back. */
const RAM = { back: 1.5, out: 1.3, steps: 9, clicks: 6 };

const tip = new Vector3();
const end = new Vector3();
const at = new Vector3();
const way = new Vector3();
const turn = new Quaternion();
const size = new Vector3();
const matrix = new Matrix4();
const FORWARD = new Vector3(0, 0, 1);
/** A ring's own x along the chain, lying flat and standing on edge. */
const FLAT = new Quaternion().setFromEuler(new Euler(Math.PI / 2, 0, Math.PI / 2));
const EDGE = new Quaternion().setFromEuler(new Euler(0, Math.PI / 2, 0));
const link = new Quaternion();
/** How wide a link is, in pixels. */
const LINK = 4.2;

/**
 * The melee arms' own pieces: the weight and its chain while it swings or
 * flies, the hook while it is out, a ram that strikes. Each stands where the
 * simulation has it. The one on the arm is hidden meanwhile.
 */
export class MeleeActors {
  readonly root = new Group();
  private readonly pools = new Map<PartModel, Part[]>();
  private readonly used = new Map<PartModel, number>();
  private readonly links = chain();
  private linked = 0;
  private readonly thread = lookMaker(
    ({ bullets }) => bullets.playerColor,
    ({ bullets }) => ({
      ...{ colour: markColour(bullets.playerColor, 1.6), alpha: 0.9, light: 0.8 },
      ...{ soft: 0.3, band: true },
    }),
  );

  constructor() {
    this.root.add(this.links);
  }

  /** Draws them for a mech that has just been posed. */
  draw(mech: Mech | null, moment: Moment): void {
    const { player } = moment.world;
    this.used.clear();
    this.linked = 0;
    if (mech && !isDown(player.armour)) {
      for (const slot of GEAR_SLOTS) this.arm(mech, slot, moment);
    }
    for (const [model, pool] of this.pools) {
      const count = this.used.get(model) ?? 0;
      pool.forEach(({ root }, i) => (root.visible = i < count));
    }
    this.links.count = this.linked;
    this.links.visible = this.linked > 0;
    if (this.linked > 0) this.links.instanceMatrix.needsUpdate = true;
  }

  private arm(mech: Mech, slot: GearSlot, moment: Moment): void {
    const { world, stats, alpha, tuning, space } = moment;
    const part = mech.partIn(MODEL_SLOT[slot]);
    const settings = stats.guns[slot];
    const gun = world.player.weapon.guns[slot];
    if (!part || !settings) return;
    const { load, recoil } = part.moving;
    if (recoil && settings.pile) {
      const { age } = gun.pile;
      const ready = readyShare(gun, settings) ?? 1;
      // Right out as it strikes, and then back click by click, to stand drawn until the next.
      const back = Math.floor(ready * RAM.clicks) / RAM.clicks;
      const z = age !== null && age < RAM.steps ? RAM.out : RAM.out - back * (RAM.out + RAM.back);
      recoil.node.position.z = recoil.restPosition.z + z;
    }
    if (!load) return;
    const { ball, hook } = gun;
    load.node.visible = ball.weights.length === 0 && hook.phase === null;
    if (load.node.visible) return;
    load.node.getWorldPosition(tip);
    const { modelScale } = tuning.stage;
    if (settings.ball) {
      const full = settings.ball.radius / WEIGHT_RADIUS;
      // It grows from the size it has on the arm to the size it strikes with, as it comes out.
      const grown = Math.min(1, ball.wind / 12);
      for (const { x, y, prevX, prevY } of ball.weights) {
        const atX = prevX + (x - prevX) * alpha;
        const atY = prevY + (y - prevY) * alpha;
        const piece = this.take(LOOSE_WEIGHT, moment);
        place(piece.position, space, atX, atY, space.plane);
        piece.scale.setScalar(modelScale + (full - modelScale) * grown);
        piece.rotation.set(0, yawOf(space, ball.angle), ball.turned * 0.7);
        this.chain(tip, piece.position);
      }
    }
    if (settings.hook && hook.phase !== null) {
      const piece = this.take(LOOSE_HOOK, moment);
      const atX = hook.prevX + (hook.x - hook.prevX) * alpha;
      const atY = hook.prevY + (hook.y - hook.prevY) * alpha;
      place(piece.position, space, atX, atY, space.plane);
      piece.scale.setScalar(modelScale * 1.15);
      piece.rotation.set(0, yawOf(space, hook.angle), 0);
      this.line(tip, piece.position, moment);
    }
  }

  /** One of the loose pieces of a shape, made if there is none to spare. */
  private take(model: PartModel, { mesh }: Moment): Group {
    let pool = this.pools.get(model);
    if (!pool) this.pools.set(model, (pool = []));
    const next = this.used.get(model) ?? 0;
    this.used.set(model, next + 1);
    if (!pool[next]) {
      const part = new Part(model, mesh);
      pool.push(part);
      this.root.add(part.root);
    }
    return pool[next].root;
  }

  /** Links from one place on the stage to another, hanging a little. */
  private chain(from: Vector3, to: Vector3): void {
    end.copy(to);
    const length = from.distanceTo(end);
    const count = Math.max(1, Math.min(36, Math.round(length / 5.5)));
    way.copy(end).sub(from).normalize();
    turn.setFromUnitVectors(FORWARD, way);
    for (let i = 0; i < count && this.linked < MOST_LINKS; i++) {
      const share = (i + 0.5) / count;
      at.copy(from).lerp(end, share);
      at.y -= Math.sin(share * Math.PI) * Math.min(5, length * 0.05);
      // Every other link lies on its side. A link's ring is longest along the chain.
      link.multiplyQuaternions(turn, i % 2 === 0 ? FLAT : EDGE);
      size.set((length / count) * 1.5, LINK, LINK);
      matrix.compose(at, link, size);
      this.links.setMatrixAt(this.linked, matrix);
      this.linked += 1;
    }
  }

  /** The hook's line: a taut thread of your light, thin enough to see past. */
  private line(from: Vector3, to: Vector3, { marks, tuning }: Moment): void {
    way.copy(to).sub(from);
    const length = way.length();
    if (length < 1) return;
    const { lineWidth } = tuning.meleeLook;
    marks.jet(from, way.divideScalar(length), length, lineWidth, this.thread(tuning), 1);
  }

  dispose(): void {
    for (const pool of this.pools.values()) for (const part of pool) part.dispose();
    this.links.geometry.dispose();
    this.links.material.dispose();
    this.links.dispose();
    this.root.removeFromParent();
  }
}

function chain(): InstancedMesh<TorusGeometry, MeshStandardMaterial> {
  const steel = new MeshStandardMaterial({ color: '#7c838b', metalness: 0.7, roughness: 0.5 });
  const mesh = new InstancedMesh(new TorusGeometry(0.5, 0.16, 4, 8), steel, MOST_LINKS);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.visible = false;
  return mesh;
}
