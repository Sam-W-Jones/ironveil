import { Group, Vector3 } from 'three';
import { markColour, Marks, type MarkLook } from './marks';
import { depthOf, place, viewDirection, type Space } from './space';
import { Sparks, type SparkBurst, type SparkFlight } from './sparks';

/** The most marks on the floor, in the air, and sparks at once. */
const MOST_FLOOR = 256;
const MOST_AIR = 1024;
const MOST_SPARKS = 500;

/** Just over the floor, so that marks never flicker against it. */
const FLOOR_MARK = 0.6;

const at = new Vector3();
const across = new Vector3();
const along = new Vector3();

/** What a fight leaves on the floor and in the air, drawn afresh each frame in two calls. */
export class FightMarks {
  readonly root = new Group();
  readonly sparks = new Sparks(MOST_SPARKS);
  private readonly floor = new Marks(MOST_FLOOR);
  private readonly air = new Marks(MOST_AIR);
  private readonly view = new Vector3();
  /** Up the screen, for marks that face the camera. */
  private readonly rise = new Vector3();
  private space: Space;
  private flight: SparkFlight | null = null;

  constructor(space: Space) {
    this.space = space;
    this.aim(space);
    this.floor.mesh.renderOrder = 1;
    this.air.mesh.renderOrder = 10;
    this.root.add(this.floor.mesh, this.air.mesh);
  }

  /** Follows a change of the camera's tilt. */
  aim(space: Space): void {
    this.space = space;
    const { x, y, z } = viewDirection(space);
    this.view.set(x, y, z);
    this.rise.set(1, 0, 0).cross(this.view).normalize();
  }

  /** Starts a frame, `dt` seconds of the simulation after the last. */
  begin(dt: number, flight: SparkFlight): void {
    this.floor.clear();
    this.air.clear();
    this.flight = flight;
    this.sparks.step(dt, flight);
  }

  /** Ends a frame: everything added since `begin` is drawn. */
  end(): void {
    if (this.flight) this.sparks.draw(this.air, this.view, this.flight);
    this.floor.upload();
    this.air.upload();
  }

  /**
   * A round mark on the floor under room point (x, y). It is round on the
   * floor itself, so it is seen squashed by the camera's lean, like the feet
   * that stand in it.
   */
  onFloor(x: number, y: number, radius: number, look: MarkLook, share?: number): void {
    place(at, this.space, x, y, FLOOR_MARK);
    across.set(radius, 0, 0);
    along.set(0, 0, radius);
    this.floor.add(at, across, along, look, share);
  }

  /**
   * A mark at the bullets' height round room point (x, y), seen as a true
   * circle: for anything whose size matters to the fight.
   */
  onPlane(x: number, y: number, radius: number, look: MarkLook, share?: number): void {
    place(at, this.space, x, y, this.space.plane);
    across.set(radius, 0, 0);
    along.set(0, 0, depthOf(this.space, radius));
    this.air.add(at, across, along, look, share);
  }

  /** A glow at a point of the stage, facing the camera. */
  inAir(point: Vector3, radius: number, look: MarkLook, share?: number): void {
    across.set(radius, 0, 0);
    along.copy(this.rise).multiplyScalar(radius);
    this.air.add(point, across, along, look, share);
  }

  /** A flame or a flash from `from`, `length` long, the way `direction` points. */
  jet(
    from: Vector3,
    direction: Vector3,
    length: number,
    width: number,
    look: MarkLook,
    share?: number,
  ): void {
    along.copy(direction).multiplyScalar(length / 2);
    at.copy(from).add(along);
    across.crossVectors(along, this.view);
    if (across.lengthSq() < 1e-6) across.set(1, 0, 0);
    across.setLength(width / 2);
    this.air.add(at, across, along, look, share);
  }

  /** Throws sparks from a point of the stage. */
  throw(point: Vector3, burst: SparkBurst): void {
    this.sparks.throw(point, burst);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.floor.dispose();
    this.air.dispose();
  }
}

/** The soft shadow under everything that stands: it seats a mech on the floor where no shadow map does. */
export const SHADOW: MarkLook = { colour: markColour('#000000'), alpha: 0.62, soft: 1 };
