import { Matrix4, Mesh, Quaternion, Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import type { Point } from '../data/schemas';
import { ModelRandom } from '../models/random';
import { breaking, nearest, spread, type Shard } from '../models/shards';
import { finish } from '../models/steps';
import type { EnemyBody } from './enemyBody';

import { depthOf, roomYOf, type Space } from './space';

/** One piece of a wreck, and everything about its flight, which is worked out before it breaks off. */
interface Piece {
  readonly mesh: Mesh;
  /** The mesh of the body it is part of until then. */
  readonly from: Mesh;
  readonly shard: Shard;
  /** Which burst breaks it off. */
  burst: number;
  /** Where it was in that moment, and its middle. */
  readonly start: Matrix4;
  readonly centre: Vector3;
  /** Where its middle comes to rest, and the turn that leaves it lying flat. */
  readonly rest: Vector3;
  readonly axis: Vector3;
  angle: number;
  /** How long it flies, and how high it hops as it lands, in seconds and pixels. */
  flight: number;
  hop: number;
}

/** Where a boss came apart, and what its pieces must keep off. */
export interface WreckSite extends Point {
  readonly radius: number;
  readonly space: Space;
  readonly look: Tuning['fall'];
  /** Room pixels for one unit of its model. */
  readonly unit: number;
  readonly seed: number;
  /** When each burst comes, in seconds. */
  readonly times: readonly number[];
  /** How far sunk its body is, `at` seconds in. */
  readonly sunk: (at: number) => number;
  /** Moves a spot off whatever a piece that reaches so far must not lie on. */
  readonly clear: (spot: Point, reach: number) => Point;
}

/** The last of a flight is a hop and a slide: how long it takes, and its share of the way. */
const HOP_TIME = 0.28;
const HOP_SHARE = 0.14;
const TAU = Math.PI * 2;

const spin = new Matrix4();
const back = new Matrix4();
const middle = new Vector3();
const turned = new Quaternion();

/**
 * A boss's body in pieces. Until its burst, each piece rides on the body as
 * it sinks. Then it flies, lands, hops once and lies still. All of it goes by
 * the time given, so any moment of it can be drawn, in any order.
 */
export class Wreck {
  readonly pieces: readonly Piece[];
  /** Where each burst goes off, on the stage. */
  readonly bursts: readonly Vector3[];
  /** When the last piece lies still, in seconds. */
  readonly settled: number;
  /** The time last drawn. Once all of it lies still there is nothing to do. */
  private drawn = -1;

  constructor(
    readonly body: EnemyBody,
    private readonly site: WreckSite,
    shadow: boolean,
  ) {
    const random = new ModelRandom(site.seed);
    this.sink(0);
    const pieces: Piece[] = [];
    for (const { mesh: from, shards } of finish(breaking(body.root, site.look.pieces))) {
      for (const shard of shards) {
        const mesh = new Mesh(shard.geometry, from.material);
        mesh.castShadow = mesh.receiveShadow = shadow;
        mesh.matrixAutoUpdate = false;
        const [start, centre] = [from.matrixWorld.clone(), shard.centre.clone()];
        centre.applyMatrix4(start);
        const [rest, axis] = [new Vector3(), new Vector3()];
        pieces.push({
          mesh,
          from,
          shard,
          burst: 0,
          start,
          centre,
          rest,
          axis,
          angle: 0,
          flight: 1,
          hop: 0,
        });
      }
    }
    this.pieces = pieces;
    this.share();
    this.bursts = site.times.map((time, i) => {
      this.sink(time);
      const own = pieces.filter(({ burst }) => burst === i);
      for (const piece of own) this.launch(piece, random);
      const at = new Vector3();
      if (own.length === 0) return at.set(site.x, site.space.plane, depthOf(site.space, site.y));
      for (const { centre } of own) at.addScaledVector(centre, 1 / own.length);
      return at;
    });
    const last = pieces.map(({ burst, flight }) => site.times[burst] + flight + HOP_TIME);
    this.settled = Math.max(0, ...last);
    // The pieces stand in for it from the first moment, so that none of them jumps.
    for (const { from } of pieces) from.visible = false;
  }

  /** Puts every piece where it is `at` seconds in. */
  pose(at: number): void {
    if (Math.min(at, this.settled) === this.drawn) return;
    this.drawn = Math.min(at, this.settled);
    const { times } = this.site;
    if (at < times[times.length - 1]) this.sink(at);
    for (const piece of this.pieces) {
      const flown = at - times[piece.burst];
      if (flown < 0) piece.mesh.matrix.copy(piece.from.matrixWorld);
      else this.fly(piece, flown);
      piece.mesh.matrixWorldNeedsUpdate = true;
    }
  }

  /** Gives the body back whole. */
  mend(): void {
    for (const { from, mesh } of this.pieces) {
      from.visible = true;
      mesh.removeFromParent();
    }
  }

  private sink(at: number): void {
    const { body, site } = this;
    body.sag(site.sunk(at));
    // As for any enemy, the root's place is in model units.
    body.root.scale.setScalar(site.unit);
    body.root.position.multiplyScalar(site.unit);
    body.root.updateMatrixWorld(true);
  }

  /** Shares the pieces out between the bursts: each takes those round one spot, and the last the heart of it. */
  private share(): void {
    const { pieces, site } = this;
    const bursts = site.times.length;
    if (bursts < 2) return;
    const heart = new Vector3(site.x, 0, depthOf(site.space, site.y));
    for (const { centre } of pieces) heart.y += centre.y / pieces.length;
    const inward = [...pieces].sort(
      (a, b) => a.centre.distanceToSquared(heart) - b.centre.distanceToSquared(heart),
    );
    const core = Math.max(1, Math.round(pieces.length / 5));
    for (const piece of inward.splice(0, core)) piece.burst = bursts - 1;
    const spots = spread(
      inward.map(({ centre }) => centre),
      bursts - 1,
    );
    for (const piece of inward) piece.burst = nearest(spots, piece.centre);
  }

  /** Works out one piece's flight, from where the body has it now. */
  private launch(piece: Piece, random: ModelRandom): void {
    const { site } = this;
    const { space, look, radius } = site;
    const { start, centre, rest, axis, shard, from } = piece;
    start.copy(from.matrixWorld);
    centre.copy(shard.centre).applyMatrix4(start);
    const [dx, dy] = [centre.x - site.x, roomYOf(space, centre.z) - site.y];
    const out = Math.hypot(dx, dy);
    const way = (out > 1 ? Math.atan2(dy, dx) : random.next() * TAU) + (random.next() - 0.5) * 0.9;
    const core = piece.burst === site.times.length - 1;
    const push =
      radius * look.reach * (core ? 0.1 + 0.3 * random.next() : 0.35 + 0.65 * random.next());
    const half = shard.half.toArray();
    const reach = Math.max(...half) * site.unit;
    const goal = {
      x: site.x + Math.cos(way) * (out + push),
      y: site.y + Math.sin(way) * (out + push),
    };
    const spot = site.clear(goal, reach);
    // It comes to rest on its broadest side, not quite flat.
    const thin = half.indexOf(Math.min(...half));
    middle.set(0, 0, 0).setComponent(thin, 1).transformDirection(start);
    if (middle.y < 0) middle.negate();
    const lie = new Vector3(
      (random.next() - 0.5) * 0.5,
      1,
      (random.next() - 0.5) * 0.5,
    ).normalize();
    turned.setFromUnitVectors(middle, lie);
    const sin = Math.sqrt(Math.max(0, 1 - turned.w * turned.w));
    if (sin > 1e-3) axis.set(turned.x, turned.y, turned.z).divideScalar(sin);
    else axis.set(-Math.sin(way), 0, Math.cos(way));
    // Small ones tumble right over on the way.
    const tumbles = reach < radius * 0.5 ? 1 : 0;
    piece.angle = 2 * Math.acos(Math.min(1, turned.w)) + tumbles * TAU;
    const thick = half[thin] * site.unit;
    rest.set(spot.x, Math.min(thick, look.tallPx - thick), depthOf(space, spot.y));
    piece.flight = 0.34 + 0.26 * random.next() + (core ? 0.08 : 0);
    piece.hop = 2 + 5 * random.next();
  }

  private fly({ mesh, start, centre, rest, axis, angle, flight, hop }: Piece, t: number): void {
    const { gravity } = this.site.look;
    const landed = t >= flight;
    const slid = landed ? 1 - (1 - Math.min(1, (t - flight) / HOP_TIME)) ** 2 : 0;
    const gone = landed ? 1 - HOP_SHARE * (1 - slid) : ((1 - HOP_SHARE) * t) / flight;
    middle.lerpVectors(centre, rest, gone);
    if (landed) {
      const u = Math.min(1, (t - flight) / HOP_TIME);
      middle.y = rest.y + hop * 4 * u * (1 - u);
    } else {
      const lift = (rest.y - centre.y) / flight + (gravity * flight) / 2;
      middle.y = centre.y + lift * t - (gravity * t * t) / 2;
    }
    mesh.matrix
      .makeTranslation(middle.x, middle.y, middle.z)
      .multiply(spin.makeRotationAxis(axis, angle * gone))
      .multiply(back.makeTranslation(-centre.x, -centre.y, -centre.z))
      .multiply(start);
  }
}
