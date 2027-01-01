import { Group, Vector3 } from 'three';
import { markColour, Marks, type MarkLook } from './marks';
import { Scars } from './scars';
import { depthOf, place, viewDirection, type Space } from './space';
import { Sparks, type SparkBurst, type SparkFlight } from './sparks';

/** The most lights on the floor, marks on it, marks in the air, and sparks at once. */
const MOST_LIGHTS = 128;
const MOST_FLOOR = 2400;
const MOST_AIR = 1024;
const MOST_SPARKS = 500;

/** Just over the floor, so that marks never flicker against it. */
const FLOOR_MARK = 0.6;
const FLOOR_LIGHT = 0.4;

const at = new Vector3();
/** How far up a camera low enough to see glows cut by the floor has its picture stand: the game's own never is. */
const UPRIGHT = 0.91;
/** How far over the floor the middle of a glow is then, as a share of its size: it is faint so near its edge. */
const CLEAR = 0.75;
const across = new Vector3();
const along = new Vector3();

/** What a fight leaves on the floor and in the air, drawn afresh each frame in three calls. */
export class FightMarks {
  readonly root = new Group();
  readonly sparks = new Sparks(MOST_SPARKS);
  /** What stays on the floor, from one frame to the next. */
  readonly scars = new Scars();
  private readonly lights = new Marks(MOST_LIGHTS, true);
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
    // Over the floor's shadows, so that light falls on a shaded floor as on any other.
    this.lights.mesh.renderOrder = 0.5;
    this.floor.mesh.renderOrder = 1;
    this.air.mesh.renderOrder = 10;
    this.root.add(this.scars.mesh, this.lights.mesh, this.floor.mesh, this.air.mesh);
  }

  /** Follows a change of the camera's tilt. */
  aim(space: Space): void {
    this.space = space;
    const { x, y, z } = viewDirection(space);
    this.view.set(x, y, z);
    this.rise.set(1, 0, 0).cross(this.view).normalize();
  }

  /** Turns what faces the camera toward another one, which looks along `view` with `rise` up its picture. */
  face(view: Vector3, rise: Vector3): void {
    this.view.copy(view);
    this.rise.copy(rise);
  }

  /** Starts a frame, `dt` seconds of the simulation after the last. */
  begin(dt: number, flight: SparkFlight): void {
    this.lights.clear();
    this.floor.clear();
    this.air.clear();
    this.flight = flight;
    this.sparks.step(dt, flight);
  }

  /** Takes away everything there is, on the floor and in the air. */
  clear(): void {
    this.sparks.clear();
    this.scars.clear();
  }

  /** Adds what `draw` does with only `share` of its strength, and nothing at all at 0. One such in another fades it further. */
  faded(share: number, draw: () => void): void {
    if (share <= 0) return;
    const all = [this.lights, this.floor, this.air];
    const was = this.air.strength;
    for (const marks of all) marks.strength = was * share;
    draw();
    for (const marks of all) marks.strength = was;
  }

  /** Ends a frame: everything added since `begin` is drawn. */
  end(): void {
    if (this.flight) this.sparks.draw(this.air, this.view, this.flight);
    this.lights.upload();
    this.floor.upload();
    this.air.upload();
    this.scars.end();
  }

  /** How many lights fall on the floor now, for the tests. */
  get lit(): number {
    return this.lights.size;
  }

  /** Light on the floor under room point (x, y), round on the floor itself. The look's colour multiplies the floor's. */
  light(x: number, y: number, radius: number, look: MarkLook, share?: number): void {
    place(at, this.space, x, y, FLOOR_LIGHT);
    across.set(radius, 0, 0);
    along.set(0, 0, radius);
    this.lights.add(at, across, along, look, share);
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

  /** A part of an `onFloor` mark: `half` radians either side of `angle`, as seen from straight above. */
  floorArc(
    x: number,
    y: number,
    angle: number,
    half: number,
    radius: number,
    look: MarkLook,
    share?: number,
  ): void {
    const [cos, sin] = [Math.cos(angle) * radius, Math.sin(angle) * radius];
    place(at, this.space, x, y, FLOOR_MARK);
    along.set(cos, 0, sin);
    across.set(-sin, 0, cos);
    this.floor.add(at, across, along, look, share, half);
  }

  /** A straight line on the floor, `width` wide, between two points `dx1, dy1` and `dx2, dy2` pixels from the feet of whatever stands at (x, y). */
  floorLine(
    x: number,
    y: number,
    dx1: number,
    dy1: number,
    dx2: number,
    dy2: number,
    width: number,
    look: MarkLook,
    share?: number,
  ): void {
    place(at, this.space, x, y, FLOOR_MARK);
    at.x += (dx1 + dx2) / 2;
    at.z += (dy1 + dy2) / 2;
    along.set((dx2 - dx1) / 2, 0, (dy2 - dy1) / 2);
    across.set(-along.z, 0, along.x).setLength(width / 2);
    this.floor.add(at, across, along, look, share);
  }

  /**
   * A mark at the bullets' height round room point (x, y), seen as a true
   * circle: for anything whose size matters to the fight.
   */
  onPlane(x: number, y: number, radius: number, look: MarkLook, share?: number): void {
    // Just over it, as it is also the height of the tops of cover.
    place(at, this.space, x, y, this.space.plane + FLOOR_MARK);
    across.set(radius, 0, 0);
    along.set(0, 0, depthOf(this.space, radius));
    this.air.add(at, across, along, look, share);
  }

  /** A part of an `onPlane` mark: `half` radians either side of `angle`, as the fight measures them. */
  arc(
    x: number,
    y: number,
    angle: number,
    half: number,
    radius: number,
    look: MarkLook,
    share?: number,
  ): void {
    const { space } = this;
    const cos = Math.cos(angle) * radius;
    const sin = Math.sin(angle) * radius;
    place(at, space, x, y, space.plane + FLOOR_MARK);
    along.set(cos, 0, depthOf(space, sin));
    across.set(-sin, 0, depthOf(space, cos));
    this.air.add(at, across, along, look, share, half);
  }

  /**
   * A straight band at the bullets' height, from room point (x, y), `length`
   * pixels the way of `angle` and `width` wide, just as the fight measures it.
   */
  band(
    x: number,
    y: number,
    angle: number,
    length: number,
    width: number,
    look: MarkLook,
    share?: number,
  ): void {
    const { space } = this;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    place(at, space, x + (cos * length) / 2, y + (sin * length) / 2, space.plane + FLOOR_MARK);
    along.set((cos * length) / 2, 0, depthOf(space, (sin * length) / 2));
    across.set((-sin * width) / 2, 0, depthOf(space, (cos * width) / 2));
    this.air.add(at, across, along, look, share);
  }

  /** A glow at a point of the stage, facing the camera. */
  inAir(point: Vector3, radius: number, look: MarkLook, share?: number): void {
    across.crossVectors(this.view, this.rise).setLength(radius);
    along.copy(this.rise).multiplyScalar(radius);
    at.copy(point);
    // To a camera low down it stands upright, and the floor would cut it off along a line.
    const low = Math.min(1, Math.max(0, (this.rise.y - UPRIGHT) / (1 - UPRIGHT)) * 2);
    at.y += low * Math.max(0, radius * CLEAR - at.y);
    this.air.add(at, across, along, look, share);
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

  /** A flat pane anywhere on the stage, reaching `wide` to either side of its middle and `tall` up and down. */
  pane(middle: Vector3, wide: Vector3, tall: Vector3, look: MarkLook, share?: number): void {
    this.air.add(middle, wide, tall, look, share);
  }

  /** Throws sparks from a point of the stage. */
  throw(point: Vector3, burst: SparkBurst): void {
    this.sparks.throw(point, burst);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.scars.dispose();
    this.lights.dispose();
    this.floor.dispose();
    this.air.dispose();
  }
}

/** The soft shadow under everything that stands: it seats a mech on the floor where no shadow map does. */
export const SHADOW: MarkLook = { colour: markColour('#000000'), alpha: 0.62, soft: 1 };
