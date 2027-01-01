import { Group, Vector3, type PerspectiveCamera } from 'three';
import type { Tuning } from '../config/tuning';
import type { MeshOptions } from '../models/bake';
import type { MechChoice } from '../models/mech';
import { actAt, createAct, trembling } from './acting';
import { Air } from './air';
import { MOUTH, ringsAt } from './barrel';
import { Breech } from './breech';
import { lateGo, mix, shock, smooth, span } from './curve';
import type { Plan } from './draw';
import { FallScene } from './fall/fallScene';
import { Flames, jetsOf } from './flames';
import { BARREL } from './railKits';
import { Rider } from './rider';
import { BRAKING, DRIVEN, DROPPING, FALLING, PLUNGING, STANDING, TUCKED } from './stance';
import { Ship } from './ship';
import { Sky } from './sky';
import { skyOf } from './backdrop';
import { breechAir, passAir, rideAir } from './airInside';
import { outsideAir } from './airOutside';
import { Lighting } from './lighting';
import { createPlume, plumeAt } from './plume';
import type { Weather } from './weather';
import { flowAt } from './tempo';
import { isFall, type Cues, type ShotName } from './timeline';
import { Tunnel } from './tunnel';
import type { Point, Scene, Spots } from './view';

/** One moment of the launch, as it is to be drawn. */
export interface Instant {
  readonly shot: ShotName;
  readonly ms: number;
  readonly dt: number;
  /** A picture that must not move: nothing trembles, and nothing in the air. */
  readonly still: boolean;
}

/** Every way it lies in the air: the camera stands off far enough for all of them. */
const FALLEN = [FALLING, PLUNGING, TUCKED, DROPPING, BRAKING] as const;

/** How long the outer doors take to part, in beats. */
const DOORS = 2.2;

/**
 * Everything the launch shows, built once and put as it is at any moment. In
 * the ship there is the breech and the barrel, on the ride a tube that goes
 * by, outside the ship, the planet and the sun, and then what lies between
 * those and the ground. The mech is in all of them, where its act says.
 */
export class LaunchScene {
  readonly root = new Group();
  readonly rider: Rider;
  readonly spots: Spots;
  private readonly act = createAct();
  private readonly breech: Breech;
  private readonly tunnel = new Tunnel();
  private readonly ship: Ship;
  private readonly sky = new Sky();
  private readonly fall: FallScene;
  private readonly flames: Flames;
  private readonly air = new Air();
  private readonly lighting = new Lighting();
  private readonly back = new Vector3();
  private readonly plume = createPlume();

  constructor(
    choice: MechChoice,
    private readonly plan: Plan,
    private readonly cues: Cues,
    options: MeshOptions,
  ) {
    const { look, quirk } = plan;
    this.rider = new Rider(choice, options);
    this.breech = new Breech(this.rider, look, quirk, options);
    this.ship = new Ship(look.side);
    this.fall = new FallScene(look.side);
    this.flames = new Flames(jetsOf(this.rider));
    this.spots = this.spotsNow(choice);
    const { root } = this;
    root.add(this.sky.mesh, this.rider.root, this.breech.root, this.tunnel.root, this.ship.root);
    root.add(this.fall.root, this.flames.mesh, this.air.marks.mesh, this.lighting.root);
  }

  /** Where the close shots look, with the mech on its feet. */
  private spotsNow(choice: MechChoice): Spots {
    const { mech } = this.rider;
    const { nodes, mounts } = mech.rig;
    // On the ride it is bent low, and the last of that shot is all face.
    this.rider.pose(DRIVEN, 0, 0, { still: true });
    this.rider.root.updateMatrixWorld(true);
    const driven = nodes.head.getWorldPosition(new Vector3());
    this.rider.pose(STANDING, 0, 0, { still: true });
    this.rider.root.updateMatrixWorld(true);
    const at = (node: { getWorldPosition(out: Vector3): Vector3 }): Point =>
      node.getWorldPosition(new Vector3()).toArray() as Point;
    // The arm with a weapon in its hand, or else whichever the camera is beside.
    const held = ([1, -1] as const).filter(
      (side) => choice[side === 1 ? 'left' : 'right']?.mount === 'hand',
    );
    const armSide =
      held.includes(this.plan.look.side) || held.length === 0 ? this.plan.look.side : held[0];
    const [fore, grip] =
      armSide === 1 ? [nodes.leftForeArm, mounts.leftGrip] : [nodes.rightForeArm, mounts.rightGrip];
    const [elbow, hand] = [at(fore), at(grip)];
    const head = at(nodes.head);
    const chest = at(nodes.torso);
    return {
      head: [head[0], head[1] + 0.55, head[2] + 0.5],
      chest: [chest[0], chest[1] + 1.75, chest[2] + 1],
      back: at(mounts.back),
      // Raised as it is tried, the hand is before the elbow and not under it.
      arm: [mix(elbow[0], hand[0], 0.5) + armSide * 0.3, elbow[1] + 0.5, elbow[2] + 1.4],
      armSide,
      driven: [driven.x, driven.y + 0.3, driven.z + 0.8],
      reach: Math.max(...FALLEN.map((stance) => this.rider.reachIn(stance))),
    };
  }

  /** What the shots need to know, at this moment. */
  scene(ms: number): Scene {
    const { act, cues, spots, plan, rider } = this;
    actAt(act, ms, flowAt(ms, cues), cues, plan.look.side);
    return { ms, cues, act, size: rider.size, spots, side: plan.look.side };
  }

  /** Puts everything where it is. The camera must be in its place already. */
  pose({ shot, ms, dt, still }: Instant, camera: PerspectiveCamera, tuning: Tuning): void {
    const { act, cues, rider, breech, tunnel, ship, sky, fall, flames, plan } = this;
    const flow = flowAt(ms, cues);
    const time = flow / 1000;
    actAt(act, ms, flow, cues, plan.look.side, still);
    const inside = isInside(shot);
    const riding = shot === 'ride';
    breech.root.visible = inside;
    breech.barrel.mesh.visible = inside && !riding;
    tunnel.root.visible = riding;
    ship.root.visible = shot === 'out';
    sky.mesh.visible = !riding && shot !== 'under';
    this.hide(riding);
    const { root } = rider;
    root.position.set(act.x, act.y, act.z);
    root.rotation.set(act.pitch, act.yaw, act.roll, 'YXZ');
    root.rotateY(act.spin);
    // It turns about its middle, not its feet.
    if (!inside) this.turnAboutMiddle();
    rider.pose(act.stance, time, dt, { still, fast: act.thrust > 0.6 }, act.loose);
    this.light(act.eyes, act.thrust, tuning.launchFlame.jets);
    const open = smooth(span(ms, cues.doors, cues.doors + cues.beat * DOORS));
    breech.pose(act, open, still ? 0 : trembling(ms, cues), time, tuning.launchLight);
    const dead = plan.quirk === 'ring-out' ? plan.look.ring : -1;
    ringsAt(breech.barrel.lit, ms, cues, dead, tuning.launchLight);
    breech.barrel.light(shot === 'pass' ? act.thrust : 0, act.z, tuning.launchLight);
    const ridden = (ms - cues.shots.ride.from) / cues.beat;
    tunnel.pose(ridden, cues.beat, act.thrust, still, tuning);
    // The rings in its mouth gather, blaze, and are spent: a bright one whipped across the picture would be one flicker more.
    const spent = 1 - smooth(span(ms, cues.muzzle, cues.muzzle + cues.beat * 0.6));
    ship.pose(
      0.3 +
        1.6 * lateGo(span(ms, cues.shots.out.from, cues.muzzle), 2) * spent +
        4 * shock(ms, cues.muzzle, 700, 20) * spent * tuning.launchLight.flash,
      tuning.launchLight,
    );
    sky.place(skyOf(shot, { ms, cues, side: plan.look.side }), camera, time, tuning);
    sky.through(inside ? { y: BARREL.axis, z: MOUTH, r: BARREL.radius + 1 } : null, camera);
    this.lighting.pose({
      shot,
      ms,
      act,
      cues,
      side: plan.look.side,
      rings: breech.barrel.lit,
      middle: rider.size.top * 0.5,
      half: rider.size.half,
      sun: sky.sun,
      camera: camera.position,
      tuning,
    });
    fall.pose({ shot, ms, time, cues, act, size: rider.size, tuning }, rider.mech, camera);
    this.root.updateMatrixWorld(true);
    rider.mech.rig.mounts.back.getWorldPosition(this.back);
    flames.burn(
      {
        thrust: act.thrust,
        time: still ? 0 : time,
        plume: plumeAt(this.plume, { shot, ms, cues, act, size: rider.size }, tuning.launchFlame),
      },
      tuning.launchFlame,
    );
    this.blow(
      shot,
      { ms, time, cues, act, size: rider.size, side: plan.look.side, back: this.back, tuning },
      camera,
      still,
    );
  }

  private hide(riding: boolean): void {
    for (const child of this.breech.root.children) {
      if (child !== this.breech.sled.root && child !== this.breech.barrel.mesh)
        child.visible = !riding;
    }
  }

  private turnAboutMiddle(): void {
    const { root, size } = this.rider;
    const middle = size.top * 0.5;
    this.back.set(0, middle, 0).applyEuler(root.rotation);
    root.position.x -= this.back.x;
    root.position.y += middle - this.back.y;
    root.position.z -= this.back.z;
  }

  /** Its eyes and its glow, as awake as it is. What burns on its back is as low as its jets are while it turns. */
  private light(eyes: number, thrust: number, jets: number): void {
    const { mech } = this.rider;
    // Whatever it has for a head.
    const head = mech.skinOf('head');
    if (head) {
      head.lights = eyes;
      head.heat = 1 + 0.6 * eyes;
    }
    for (const { skin } of mech.packs) {
      skin.glow = Math.min(1, thrust * 1.4 * jets);
      skin.heat = 1 + thrust * jets;
    }
  }

  private blow(shot: ShotName, weather: Weather, camera: PerspectiveCamera, still: boolean): void {
    const { air } = this;
    air.begin(camera);
    if (still) this.glowOnly(shot, weather);
    else if (shot === 'pass') passAir(air, weather);
    else if (shot === 'ride') rideAir(air, weather);
    else if (shot === 'out') outsideAir(air, weather);
    else if (isFall(shot)) this.fall.blow(air, shot, weather);
    else breechAir(air, weather);
    air.end();
  }

  /** A still picture has no sparks, no streaks and no line behind the mech, but it keeps the cloud at the muzzle and the smoke over the ground. */
  private glowOnly(shot: ShotName, weather: Weather): void {
    const calmed = { ...weather, tuning: calm(weather.tuning) };
    if (shot === 'out') outsideAir(this.air, calmed);
    else if (shot === 'under') this.fall.blow(this.air, shot, calmed);
  }

  /** Shows every part of it at once, so that the graphics card is given all of it before the first moving frame. */
  showAll(): void {
    this.root.traverse((node) => (node.visible = true));
  }

  dispose(): void {
    this.rider.dispose();
    this.breech.dispose();
    this.tunnel.dispose();
    this.ship.dispose();
    this.sky.dispose();
    this.fall.dispose();
    this.flames.dispose();
    this.air.dispose();
    this.lighting.dispose();
    this.root.removeFromParent();
  }
}

/** Whether a shot is in the ship. */
export const isInside = (shot: ShotName): boolean => shot !== 'out' && !isFall(shot);

/** The tuning with nothing that flashes, flies or trails. */
const calm = (tuning: Tuning): Tuning => ({
  ...tuning,
  launchLight: { ...tuning.launchLight, flash: 0 },
  launchWorld: { ...tuning.launchWorld, sparks: 0, streaks: 0 },
});

/** How far off the end of the barrel is, for the camera's far plane. */
export const FAR = { inside: MOUTH + 200, outside: 14000 } as const;
