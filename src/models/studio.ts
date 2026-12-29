import {
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  PCFShadowMap,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  ShadowMaterial,
  type ColorRepresentation,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { NOISE_GLSL } from './noise';

/**
 * The black studio the mechs were designed in: large soft lights that show
 * up as reflections along the chamfers, one key light with a shadow, a rim
 * light on each side, and a floor that fades into the dark. Sizes are in
 * model units, so a scene that draws mechs smaller scales the group it adds
 * them to. `glow.ts` holds the finishing passes.
 */

/** The dark the studio fades into. Use it as the scene's background. */
export const studioBackground = (): Color => new Color(0.0145, 0.0145, 0.0155);

/** How strong the softboxes' reflections are, for `scene.environmentIntensity`. */
export const STUDIO_ENVIRONMENT_INTENSITY = 1.05;

/** Sets a renderer's exposure and colours, and turns its shadows on. */
export function setStudioTone(renderer: WebGLRenderer): void {
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
}

/** A softbox: where it hangs, how large it is, and how bright. All of them face the middle. */
interface Softbox {
  readonly at: readonly [x: number, y: number, z: number];
  readonly size: readonly [width: number, height: number];
  readonly brightness: number;
  readonly colour?: ColorRepresentation;
}

const SOFTBOXES: readonly Softbox[] = [
  // Over the front, then a tall one behind each side.
  { at: [-3, 9, 4], size: [7, 4], brightness: 5.5 },
  { at: [-10, 3, -6], size: [2.4, 12], brightness: 9, colour: 0xe8efff },
  { at: [10, 3, -7], size: [2.4, 12], brightness: 9, colour: 0xfff0e4 },
  // Faint fill from the front, and one high at the back.
  { at: [9, 2, 7], size: [3, 8], brightness: 0.9 },
  { at: [-9, 1, 8], size: [4, 8], brightness: 1.1 },
  { at: [0, 10, -8], size: [14, 2], brightness: 4 },
];

/**
 * The softboxes as an environment map, for `scene.environment`. Metal shows
 * nothing without one. It belongs to this renderer; dispose of it with the
 * scene.
 */
export function createSoftboxEnvironment(renderer: WebGLRenderer): Texture {
  const studio = new Scene();
  studio.background = new Color(0.012, 0.012, 0.014);
  const boxes = SOFTBOXES.map(({ at, size, brightness, colour = 0xffffff }) => {
    const box = new Mesh(
      new PlaneGeometry(...size),
      new MeshBasicMaterial({
        color: new Color(colour).multiplyScalar(brightness),
        side: DoubleSide,
      }),
    );
    box.position.set(...at);
    box.lookAt(0, 0, 0);
    studio.add(box);
    return box;
  });
  const generator = new PMREMGenerator(renderer);
  const target = generator.fromScene(studio, 0.03);
  generator.dispose();
  // The map is the inside of a render target, which three.js frees only when told to itself.
  target.texture.addEventListener('dispose', () => target.dispose());
  for (const box of boxes) {
    box.geometry.dispose();
    box.material.dispose();
  }
  return target.texture;
}

export interface StudioLights {
  /** Holds all three, and the key's target. */
  readonly group: Group;
  /** From above the front: the only one that casts a shadow. */
  readonly key: DirectionalLight;
  /** Cool, from behind the mech's right. */
  readonly rimCool: DirectionalLight;
  /** Warm, from behind its left. */
  readonly rimWarm: DirectionalLight;
}

/** The three lights, set for one mech at the origin. `shadowSize` is the shadow map's side in pixels. */
export function createStudioLights(shadowSize = 2048): StudioLights {
  const key = new DirectionalLight(0xfff6ee, 2.5);
  key.position.set(-4.5, 17, 8.5);
  key.target.position.set(0, 4.5, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(shadowSize, shadowSize);
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 8, bottom: -7, near: 4, far: 36 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 4;
  const rimCool = new DirectionalLight(0xdfe8ff, 2.6);
  rimCool.position.set(-11, 7, -10);
  const rimWarm = new DirectionalLight(0xffeadc, 2.2);
  rimWarm.position.set(11, 8, -9);
  const group = new Group();
  group.add(key, key.target, rimCool, rimWarm);
  return { group, key, rimCool, rimWarm };
}

const FLOOR_VERTEX = `
varying vec3 p;
void main() {
  p = (modelMatrix * vec4(position, 1.)).xyz;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;

// A pool of light around the middle, grained at three sizes, that dies away toward the viewer.
const FLOOR_FRAGMENT = `
varying vec3 p;
uniform vec3 uLit, uDark;
uniform float uHeat;
${NOISE_GLSL}
void main() {
  float r = length(p.xz * vec2(.86, .5) - vec2(0., .4));
  float g = exp(-r * r * .03) * .75 + exp(-r * r * .006) * .25;
  float n = ns(vec3(p.xz * .7, 1.)) * .5 + ns(vec3(p.xz * 5., 4.)) * .25 + ns(vec3(p.xz * 31., 7.)) * .25;
  g *= smoothstep(15., 2., p.z);
  vec3 c = uDark + uLit * g * (.84 + .3 * n);
  c += vec3(1., .3, .03) * uHeat * exp(-dot(p.xz, p.xz) * .05) * (.6 + .6 * n);
  gl_FragColor = vec4(c, 1.);
}`;

const CONTACT_VERTEX = `
varying vec2 at;
void main() {
  at = uv * 2. - 1.;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;

const CONTACT_FRAGMENT = `
varying vec2 at;
uniform float uStrength;
void main() {
  float r = clamp((length(at) - .0625) / .9375, 0., 1.);
  float a = r < .5 ? mix(.85, .45, r * 2.) : mix(.45, 0., r * 2. - 1.);
  gl_FragColor = vec4(0., 0., 0., a * uStrength);
}`;

/** The studio's floor. Add `group` to a scene. */
export class StudioFloor {
  readonly group = new Group();
  private readonly heatUniform = { value: 0 };
  private readonly contactUniform = { value: 1 };
  private readonly catcher = new ShadowMaterial({ opacity: 0 });

  constructor(background = studioBackground()) {
    const plane = new PlaneGeometry(140, 140).rotateX(-Math.PI / 2);
    const floor = new Mesh(
      plane,
      new ShaderMaterial({
        uniforms: {
          uLit: { value: new Color(0.1, 0.1, 0.108) },
          uDark: { value: background },
          uHeat: this.heatUniform,
        },
        vertexShader: FLOOR_VERTEX,
        fragmentShader: FLOOR_FRAGMENT,
      }),
    );
    floor.position.y = -0.01;
    // The floor's own shader takes no lights, so a clear sheet over it holds the key's shadow.
    const shade = new Mesh(plane, this.catcher);
    shade.receiveShadow = true;
    // The soft dark under the feet, which a shadow map is too crisp to give.
    const contact = new Mesh(
      new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new ShaderMaterial({
        uniforms: { uStrength: this.contactUniform },
        vertexShader: CONTACT_VERTEX,
        fragmentShader: CONTACT_FRAGMENT,
        transparent: true,
        depthWrite: false,
      }),
    );
    contact.position.y = 0.005;
    contact.scale.set(9, 1, 6);
    this.group.add(floor, shade, contact);
    this.shadow = 1;
  }

  /** The orange light thrown on the floor by a burning thruster: 0.16 at full burn. */
  set heat(strength: number) {
    this.heatUniform.value = strength;
  }

  /** 0 to 1: how much of a mech's shadow shows, for one that is still being built. */
  set shadow(share: number) {
    this.catcher.opacity = 0.82 * share;
    this.contactUniform.value = share;
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const child of this.group.children) {
      if (!(child instanceof Mesh)) continue;
      child.geometry.dispose();
      child.material.dispose();
    }
  }
}
