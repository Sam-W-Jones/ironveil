import {
  Color,
  HalfFloatType,
  Mesh,
  MeshBasicMaterial,
  NoToneMapping,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';
import type { Tuning } from '../config/tuning';
import type { PlaceId } from '../data/modelIds';
import type { Rect } from '../data/schemas';
import type { Arena } from '../sim/arena';
import { FLOOR_KINDS, MOST_BLOCKS } from './floorKinds';
import type { FloorPicture } from './scenes/slabs';
import { depthOf, viewDirection, type Space } from './space';

const VERTEX = `
uniform vec2 uSize;
varying vec2 vP;
void main() {
  vP = vec2(uv.x, 1. - uv.y) * uSize;
  gl_Position = vec4(position.xy, 0., 1.);
}`;

/** What a floor is painted from. */
export interface FloorPlan {
  readonly arena: Pick<Arena, 'width' | 'height' | 'walls' | 'cover'>;
  readonly place: PlaceId;
  /** Holes in the walls, where the doors are. */
  readonly doorways: readonly Rect[];
}

/**
 * Which ways lanes run from the middle of the room, as 1 or 0 for left,
 * right, up and down: to each door. A room without one has a lane straight
 * across.
 */
export function lanesTo(
  { width, height }: Pick<Arena, 'width' | 'height'>,
  doorways: readonly Rect[],
): [number, number, number, number] {
  const some = (at: (hole: Rect) => boolean): number => Number(doorways.some(at));
  if (doorways.length === 0) return [1, 1, 0, 0];
  return [
    some(({ x, h, w }) => h > w && x < width / 2),
    some(({ x, h, w }) => h > w && x > width / 2),
    some(({ y, h, w }) => w > h && y < height / 2),
    some(({ y, h, w }) => w > h && y > height / 2),
  ];
}

const vectorOf = (r: Rect): Vector4 => new Vector4(r.x + r.w / 2, r.y + r.h / 2, r.w / 2, r.h / 2);

/**
 * The room's floor. Its pattern is worked out once, when the room is built,
 * and kept as a picture: drawing it then costs next to nothing a frame.
 */
export class Floor {
  readonly mesh: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly target: WebGLRenderTarget;

  /** `scale` is the picture's pixels for each pixel of the room. */
  constructor(
    renderer: WebGLRenderer,
    plan: FloorPlan,
    space: Space,
    look: Tuning['floor'],
    scale: number,
  ) {
    const { width, height } = plan.arena;
    // Dark colours would show steps in 8 bits, so the picture is kept in 16.
    this.target = new WebGLRenderTarget(Math.round(width * scale), Math.round(height * scale), {
      type: HalfFloatType,
      depthBuffer: false,
    });
    this.paint(renderer, plan, space, look, scale);
    const geometry = new PlaneGeometry(width, depthOf(space, height)).rotateX(-Math.PI / 2);
    this.mesh = new Mesh(geometry, new MeshBasicMaterial({ map: this.target.texture }));
    this.mesh.position.set(width / 2, 0, depthOf(space, height) / 2);
  }

  private paint(
    renderer: WebGLRenderer,
    { arena, place, doorways }: FloorPlan,
    space: Space,
    look: Tuning['floor'],
    scale: number,
  ): void {
    const blocks = [...arena.walls, ...arena.cover].slice(0, MOST_BLOCKS).map(vectorOf);
    const count = blocks.length;
    while (blocks.length < MOST_BLOCKS) blocks.push(new Vector4());
    const eye = viewDirection(space);
    const material = new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: FLOOR_KINDS[place],
      uniforms: {
        uSize: { value: new Vector2(arena.width, arena.height) },
        uBase: { value: new Color(look.baseColor) },
        uLit: { value: new Color(look.litColor) },
        uSeam: { value: new Color(look.seamColor) },
        uRadius: { value: look.lightRadius },
        uPlate: { value: look.plateSize },
        uSeams: { value: look.seamStrength },
        uGrain: { value: look.grain },
        uSheen: { value: look.sheen },
        uEdge: { value: look.edgeLight },
        uMarks: { value: look.marks },
        uPixel: { value: 1 / scale },
        // Toward the eye, as right, down the room and up.
        uEye: { value: new Vector3(-eye.x, -eye.z, -eye.y) },
        uArms: { value: new Vector4(...lanesTo(arena, doorways)) },
        uBlocks: { value: blocks },
        uCount: { value: count },
      },
      depthTest: false,
      depthWrite: false,
    });
    const plane = new PlaneGeometry(2, 2);
    const scene = new Scene();
    const quad = new Mesh(plane, material);
    quad.frustumCulled = false;
    scene.add(quad);
    const before = renderer.getRenderTarget();
    const tone = renderer.toneMapping;
    renderer.toneMapping = NoToneMapping;
    renderer.setRenderTarget(this.target);
    renderer.render(scene, new OrthographicCamera());
    renderer.setRenderTarget(before);
    renderer.toneMapping = tone;
    material.dispose();
    plane.dispose();
  }

  /** The picture it is, and how large that lies on the stage. */
  get picture(): FloorPicture {
    const { width, height } = this.mesh.geometry.parameters;
    return { picture: this.target.texture, width, depth: height };
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.target.dispose();
  }
}
