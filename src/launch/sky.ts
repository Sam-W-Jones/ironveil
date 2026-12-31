import {
  BackSide,
  Color,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  Vector4,
  type Camera,
} from 'three';
import type { Tuning } from '../config/tuning';
import { SKY_FRAGMENT, SKY_VERTEX } from './skyShader';

/** Which way things lie from the camera. It is all so far off that only that matters. Angles are in degrees. */
export interface SkyView {
  /** How far below level the middle of the planet is, and which way that is: a turn about the upright, from +z toward +x. */
  readonly down: number;
  readonly toward: number;
  /** How high over the planet the camera is, by the planet's radius. */
  readonly high: number;
  /** How high the sun is over level, the same way. */
  readonly sun: number;
  /** How much of its glare is let through: something may stand before it. */
  readonly glare: number;
  /** How much of the edge's own light there is, where a little of it is all that shows: 1 if left out. */
  readonly lit?: number;
  /** How far the night has come over the ground below, and how much of that is under cloud: as set, if left out. */
  readonly night?: number;
  readonly cover?: number;
}

const RAD = Math.PI / 180;
/** How high over the planet the ship is, by the planet's radius. */
export const HIGH = 0.113;

/** Everything outside, on one sphere round the camera: stars, the planet's dark face and its lit edge, and the sun. */
export class Sky {
  readonly mesh: Mesh<SphereGeometry, ShaderMaterial>;

  constructor() {
    const material = new ShaderMaterial({
      uniforms: {
        uDown: { value: new Vector3(0, -1, 0) },
        uSun: { value: new Vector3(0, 0, 1) },
        uSide: { value: new Vector3(1, 0, 0) },
        uSunColour: { value: new Color() },
        uStars: { value: 1 },
        uEdge: { value: 1 },
        uCloud: { value: 1 },
        uGlare: { value: 1 },
        uFold: { value: 0 },
        uTime: { value: 0 },
        uHigh: { value: HIGH },
        uNight: { value: 0 },
        uCover: { value: 0.5 },
        uRelief: { value: 1 },
        uCities: { value: 1 },
        uPort: { value: new Vector4(0, 0, 1, -2) },
      },
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      side: BackSide,
      depthTest: false,
      depthWrite: false,
    });
    this.mesh = new Mesh(new SphereGeometry(100, 24, 16), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -10;
  }

  /** The way to the sun, for the light it throws. */
  get sun(): Vector3 {
    return this.mesh.material.uniforms.uSun.value as Vector3;
  }

  place(
    { down, toward, high, sun, glare, lit = 1, night = 0, cover }: SkyView,
    camera: Camera,
    time: number,
    tuning: Tuning,
  ): void {
    const { launchWorld: world, launchLight: light, launchFall: fall } = tuning;
    this.mesh.position.copy(camera.position);
    const { uniforms } = this.mesh.material;
    const turn = toward * RAD;
    const raised = (degrees: number, out: Vector3): Vector3 =>
      out.set(
        Math.sin(turn) * Math.cos(degrees * RAD),
        Math.sin(degrees * RAD),
        Math.cos(turn) * Math.cos(degrees * RAD),
      );
    raised(-down, uniforms.uDown.value as Vector3);
    raised(sun, uniforms.uSun.value as Vector3);
    (uniforms.uSide.value as Vector3).set(Math.cos(turn), 0, -Math.sin(turn));
    (uniforms.uSunColour.value as Color).set(light.sunColour);
    uniforms.uStars.value = world.stars;
    uniforms.uEdge.value = world.edge * lit;
    uniforms.uCloud.value = world.cloud;
    uniforms.uGlare.value = world.glare * glare;
    uniforms.uFold.value = world.fold;
    uniforms.uTime.value = time;
    uniforms.uHigh.value = high;
    uniforms.uNight.value = night;
    uniforms.uCover.value = cover ?? fall.cover;
    uniforms.uRelief.value = fall.relief;
    uniforms.uCities.value = fall.cities;
  }

  /**
   * Shows it only through a round port of radius `r` with its middle at `z` straight ahead, `y` up: from inside
   * the ship no chink between two plates may let a star through. Without one, the whole sky shows.
   */
  through(
    port: { readonly y: number; readonly z: number; readonly r: number } | null,
    camera: Camera,
  ): void {
    const cone = this.mesh.material.uniforms.uPort.value as Vector4;
    if (!port) {
      cone.set(0, 0, 1, -2);
      return;
    }
    const { x, y, z } = camera.position;
    const far = Math.hypot(x, port.y - y, port.z - z);
    cone.set(-x / far, (port.y - y) / far, (port.z - z) / far, Math.cos(Math.atan(port.r / far)));
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
