import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CustomBlending,
  CylinderGeometry,
  DstColorFactor,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  OneFactor,
  PlaneGeometry,
  Points,
  Quaternion,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  Vector4,
  type Camera,
} from 'three';
import type { Tuning } from '../../config/tuning';
import { SKY_VERTEX } from '../skyShader';
import { layLand, type Land } from './land';
import type { Block, Lamp } from './laying';
import {
  BLOCK_FRAGMENT,
  BLOCK_VERTEX,
  DOME_FRAGMENT,
  GROUND_FRAGMENT,
  GROUND_VERTEX,
  LAMP_FRAGMENT,
  LAMP_VERTEX,
  MAST_FRAGMENT,
  POOL_FRAGMENT,
  POOL_VERTEX,
} from './landShader';

/** Always the same ground. */
const SEED = 731;
/** How far the ground goes, each way. */
const FAR = 13000;
/** The upright line: how far off it stands, how far to a side of straight ahead, how wide and how high it is, and how far apart its red lamps are. */
const MAST = { x: 1250, z: 9000, wide: 26, high: 3400, lamps: 380 } as const;

const UP = new Vector3(0, 1, 0);

/** What the last burn throws on the ground: where it is from, over the yard, and how strong it is. */
export interface Landing {
  readonly at: Vector3;
  readonly strength: number;
}

/** The ground under the cloud, and the air over it. Its middle is the yard; put `root` where that is. */
export class Ground {
  readonly root = new Group();
  readonly land: Land = layLand(SEED);
  private readonly all: readonly Lamp[];
  private readonly dome: Mesh<SphereGeometry, ShaderMaterial>;
  private readonly uniforms = {
    uHazeColour: { value: new Color() },
    uHazeLit: { value: new Color() },
    uHaze: { value: 0 },
    uBurnAt: { value: new Vector3() },
    uBurnColour: { value: new Color() },
    uGround: { value: 1 },
    uPanes: { value: 1 },
    uPools: { value: 1 },
    uLamps: { value: 1 },
    uLeast: { value: 1 },
    uTall: { value: 540 },
    uSeconds: { value: 0 },
  };

  constructor(side: 1 | -1) {
    const { land, root } = this;
    const up: Lamp[] = [];
    for (let y = MAST.lamps; y < MAST.high; y += MAST.lamps)
      up.push({ x: side * MAST.x, y, z: MAST.z - 40, bright: 3, pool: 0, hue: -1 });
    this.all = [...land.lamps, ...up];
    const flat = new PlaneGeometry(FAR * 2, FAR * 2).rotateX(-Math.PI / 2);
    root.add(new Mesh(flat, this.material(GROUND_VERTEX, GROUND_FRAGMENT)));
    const blocks = this.material(BLOCK_VERTEX, BLOCK_FRAGMENT);
    const box = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const drum = new CylinderGeometry(0.5, 0.5, 1, 18).translate(0, 0.5, 0);
    root.add(
      stand(
        land.blocks.filter(({ round }) => !round),
        box,
        blocks,
      ),
    );
    root.add(
      stand(
        land.blocks.filter(({ round }) => round),
        drum,
        blocks,
      ),
    );
    root.add(this.pools(), this.lamps());
    const mast = new Mesh(
      new BoxGeometry(MAST.wide, MAST.high, MAST.wide).translate(
        side * MAST.x,
        MAST.high / 2,
        MAST.z,
      ),
      this.material(GROUND_VERTEX, MAST_FRAGMENT),
    );
    root.add(mast);
    const domed = this.material(SKY_VERTEX, DOME_FRAGMENT);
    Object.assign(domed, { side: BackSide, depthTest: false, depthWrite: false });
    this.dome = new Mesh(new SphereGeometry(200, 24, 16), domed);
    this.dome.renderOrder = -10;
    root.add(this.dome);
    for (const child of root.children) child.frustumCulled = false;
  }

  private material(vertexShader: string, fragmentShader: string): ShaderMaterial {
    return new ShaderMaterial({ uniforms: this.uniforms, vertexShader, fragmentShader });
  }

  private pools(): Mesh {
    const lamps = this.all.filter(({ pool }) => pool > 0);
    const geometry = new InstancedBufferGeometry();
    const plane = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    geometry.setIndex(plane.getIndex());
    geometry.setAttribute('position', plane.getAttribute('position'));
    const pool = lamps.flatMap(({ x, z, pool: far, bright }) => [x, z, far, bright]);
    const goes = lamps.flatMap(({ hue, goX = 0, goZ = 0 }) => [hue, goX, goZ]);
    geometry.setAttribute('pool', new InstancedBufferAttribute(new Float32Array(pool), 4));
    geometry.setAttribute('goes', new InstancedBufferAttribute(new Float32Array(goes), 3));
    geometry.instanceCount = lamps.length;
    const material = this.material(POOL_VERTEX, POOL_FRAGMENT);
    Object.assign(material, {
      ...{ transparent: true, depthWrite: false, toneMapped: false },
      ...{ blending: CustomBlending, blendSrc: DstColorFactor, blendDst: OneFactor },
      ...{ polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 },
    });
    const mesh = new Mesh(geometry, material);
    mesh.renderOrder = 1;
    return mesh;
  }

  private lamps(): Points {
    const lamps = this.all;
    const geometry = new BufferGeometry();
    const at = new Float32Array(lamps.flatMap(({ x, y, z }) => [x, y, z]));
    const look = new Float32Array(
      lamps.flatMap(({ bright, hue, goX = 0, goZ = 0 }) => [bright, hue, goX, goZ]),
    );
    geometry.setAttribute('position', new BufferAttribute(at, 3));
    geometry.setAttribute('look', new BufferAttribute(look, 4));
    const material = this.material(LAMP_VERTEX, LAMP_FRAGMENT);
    Object.assign(material, { transparent: true, depthWrite: false, blending: AdditiveBlending });
    const points = new Points(geometry, material);
    points.renderOrder = 2;
    const view = new Vector4();
    points.onBeforeRender = (renderer) => {
      this.uniforms.uTall.value = renderer.getCurrentViewport(view).w;
      material.uniformsNeedUpdate = true;
    };
    return points;
  }

  /** `seconds` is from when it is out of the cloud, for what drives down there. */
  pose(
    camera: Camera,
    seconds: number,
    landing: Landing,
    { launchFall: look, launchFlame: flame }: Tuning,
  ): void {
    const { uniforms: u, dome, root } = this;
    u.uHazeColour.value.set(look.hazeColour);
    u.uHazeLit.value.set(look.hazeLit);
    u.uHaze.value = look.haze;
    u.uBurnAt.value.copy(landing.at);
    u.uBurnColour.value.set(flame.colour).multiplyScalar(landing.strength * look.landing);
    u.uGround.value = look.ground;
    u.uPanes.value = look.panes;
    u.uPools.value = look.pools;
    u.uLamps.value = look.lamps;
    u.uLeast.value = look.least;
    u.uSeconds.value = seconds;
    dome.position.copy(camera.position).sub(root.position);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.root.traverse((node) => {
      if (!(node instanceof Mesh || node instanceof Points)) return;
      (node.geometry as BufferGeometry).dispose();
      (node.material as ShaderMaterial).dispose();
      if (node instanceof InstancedMesh) node.dispose();
    });
  }
}

/** Blocks of one shape, each where it stands. */
function stand(
  blocks: readonly Block[],
  shape: BufferGeometry,
  material: ShaderMaterial,
): InstancedMesh {
  const mesh = new InstancedMesh(shape, material, blocks.length);
  const own = new Float32Array(blocks.length);
  const [at, turn, size, matrix] = [new Vector3(), new Quaternion(), new Vector3(), new Matrix4()];
  blocks.forEach((block, i) => {
    at.set(block.x, block.y ?? 0, block.z);
    turn.setFromAxisAngle(UP, block.turn);
    size.set(block.long, block.high, block.wide);
    mesh.setMatrixAt(i, matrix.compose(at, turn, size));
    own[i] = block.own;
  });
  shape.setAttribute('own', new InstancedBufferAttribute(own, 1));
  return mesh;
}
