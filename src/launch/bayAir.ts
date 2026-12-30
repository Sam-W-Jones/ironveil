import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Points,
  PointsMaterial,
  ShaderMaterial,
} from 'three';

/** How many specks of dust rise in the shaft, and how many fall from the clamps. */
export const MOTES = 90;
export const CRUMBS = 36;
/** How tall the shaft of light above the hatch is, and how wide. */
const SHAFT_HEIGHT = 24;
const SHAFT_RADIUS = 4.5;

const SHAFT_VERTEX = `varying vec3 vNormal;
varying vec3 vView;
varying float vHeight;
void main() {
  vec4 view = modelViewMatrix * vec4(position, 1.);
  vNormal = normalize(normalMatrix * normal);
  vView = normalize(-view.xyz);
  vHeight = position.y / ${SHAFT_HEIGHT.toFixed(1)};
  gl_Position = projectionMatrix * view;
}`;
// A tube seen from outside is thickest through its middle, which is how light in the air looks.
const SHAFT_FRAGMENT = `varying vec3 vNormal;
varying vec3 vView;
varying float vHeight;
uniform float uOpen;
uniform vec3 uColour;
void main() {
  float through = abs(dot(normalize(vNormal), normalize(vView)));
  float a = pow(through, 1.4) * pow(1. - vHeight, 2.2) * uOpen * .2;
  gl_FragColor = vec4(uColour, a);
}`;

/**
 * What the hatch lets up: the bright shaft above it, the dust that rises in
 * it, the grit that falls from the clamps as they open, and the sky below.
 */
export class Air {
  readonly group = new Group();
  readonly shaft: ShaderMaterial;
  readonly motes: Points;
  readonly crumbs: Points;
  private readonly owned: { dispose(): void }[] = [];

  constructor() {
    this.shaft = new ShaderMaterial({
      uniforms: { uOpen: { value: 0 }, uColour: { value: new Color(0.78, 0.86, 1) } },
      vertexShader: SHAFT_VERTEX,
      fragmentShader: SHAFT_FRAGMENT,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    });
    const tube = new CylinderGeometry(SHAFT_RADIUS, SHAFT_RADIUS, SHAFT_HEIGHT, 32, 1, true);
    tube.translate(0, SHAFT_HEIGHT / 2, 0);
    const ground = new PlaneGeometry(90, 90).rotateX(-Math.PI / 2);
    const haze = new MeshBasicMaterial({ color: new Color(0.62, 0.7, 0.82).multiplyScalar(1.4) });
    const sky = new Mesh(ground, haze);
    sky.position.y = -26;
    this.group.add(new Mesh(tube, this.shaft), sky);
    this.motes = this.dust(MOTES, 0.16);
    this.crumbs = this.dust(CRUMBS, 0.16);
    this.owned.push(this.shaft, tube, ground, haze);
  }

  private dust(count: number, size: number): Points {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(count * 3), 3));
    const material = new PointsMaterial({
      size,
      vertexColors: true,
      blending: AdditiveBlending,
      depthWrite: false,
      transparent: true,
    });
    const points = new Points(geometry, material);
    points.frustumCulled = false;
    this.group.add(points);
    this.owned.push(geometry, material);
    return points;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const part of this.owned) part.dispose();
  }
}
