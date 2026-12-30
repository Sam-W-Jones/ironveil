import { Group, PerspectiveCamera, Scene, Vector3 } from 'three';
import type { Tuning } from '../config/tuning';
import {
  createStudioLights,
  STUDIO_ENVIRONMENT_INTENSITY,
  studioBackground,
  StudioFloor,
} from '../models';
import { LoosePart } from '../models/loosePart';
import { Mech, sameMech, type MechSlot } from '../models/mech';
import { animateParts } from '../models/motion';
import { DISPLAY_SWAY, PART_FORMS } from '../models/partForms';
import type { SlotName } from '../sim/build';
import type { World } from '../sim/world';
import { closed } from '../stage/footwork';
import type { Picture } from '../stage/picture';
import { looseOf } from '../stage/salvageActors';
import { MODEL_SLOT, wearOf } from '../stage/wear';
import type { Box, Turn } from './bayView';

/** The reference's camera: how wide it sees, the height it looks at, and how much of the mech's height and width it fits. */
const FOV = 24;
const LOOK_AT = 5.75;
const FIT_HEIGHT = 12.7;
const FIT_WIDTH = 9;
/** How far the camera looks down, in radians, before you drag it. */
const TILT = 0.055;
/** How near the close-up hangs, as a share of the way to the mech. */
const NEARER = 0.72;

/** The way the mech turns to show each slot best, in radians. */
const FACING: Readonly<Record<SlotName, number>> = {
  core: 0.5,
  legs: 0.5,
  leftArm: -0.55,
  rightArm: 0.5,
  head: 0.35,
  back: Math.PI - 0.55,
};

/** Where the print of a part ends, in model units: over the tallest mech. */
const MECH_TOP = 12.5;

const ray = new Vector3();
const ahead = new Vector3();

/** What the refit bay shows now. */
export interface BayShot {
  readonly world: World;
  /** The slot picked, and the part its panel shows: null for an empty slot. */
  readonly slot: SlotName;
  readonly partId: string | null;
  readonly offline: boolean;
  /** Where the page's boxes are, and the size of the canvas they lie on. */
  readonly mechBox: Box;
  readonly partBox: Box;
  readonly width: number;
  readonly height: number;
  readonly turn: Turn;
}

/** The refit bay in 3D: your mech on a turntable in a dark studio, and the part in hand beside its panel. */
export class BayStage {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(FOV, 1, 0.5, 160);
  private readonly table = new Group();
  private readonly display = new Group();
  private readonly lights = createStudioLights();
  private readonly floor: StudioFloor;
  private mech: Mech | null = null;
  private part: { id: string; loose: LoosePart } | null = null;
  /** How lit each slot is, from 0 to 1. */
  private readonly lit: Record<MechSlot, number> = {
    core: 0,
    legs: 0,
    head: 0,
    left: 0,
    right: 0,
    back: 0,
  };
  /** The slot being printed, and how long it has been. */
  private print: { slot: MechSlot; age: number } | null = null;
  private yaw = FACING.core;
  /** The turn the mech is heading for, less what you have dragged. */
  private facing = FACING.core;
  private tilt = TILT;
  private lastSlot: SlotName | null = null;
  /** Seconds the bay has been open, for everything that sways. */
  private time = 0;

  constructor(private readonly picture: Picture) {
    const background = studioBackground();
    this.floor = new StudioFloor(background);
    this.scene.background = background;
    this.scene.environment = picture.environment;
    this.scene.environmentIntensity = STUDIO_ENVIRONMENT_INTENSITY;
    this.scene.add(this.lights.group, this.floor.group, this.table, this.display);
  }

  /** Starts a visit: the mech turns in from the side. */
  open(): void {
    this.setShadows();
    this.yaw = this.facing - 1.1;
    this.lastSlot = null;
    this.print = null;
  }

  /** Gives the main light the shadows this quality asks for. */
  private setShadows(): void {
    const { key } = this.lights;
    const size = this.picture.level.shadowMap;
    key.castShadow = size > 0;
    if (size === 0 || key.shadow.mapSize.x === size) return;
    key.shadow.mapSize.set(size, size);
    key.shadow.map?.dispose();
    key.shadow.map = null;
  }

  /** Takes the studio's reflections again, after the graphics were lost. */
  restore(): void {
    this.scene.environment = this.picture.environment;
  }

  draw(shot: BayShot, tuning: Tuning, dt: number): void {
    this.time += dt;
    this.wear(shot);
    this.show(shot);
    this.turnTable(shot, dt);
    this.aim(shot);
    this.light(shot, tuning.refit.printMs / 1000, dt);
    this.hang(shot, dt);
    this.picture.draw(this, tuning.stage.exposure, tuning.stage.bloom, dt);
  }

  /** Builds the mech again after a refit, and prints the part that changed. */
  private wear({ world, slot }: BayShot): void {
    const choice = wearOf(world.player.build, world.content);
    if (this.mech && sameMech(this.mech.choice, choice)) return;
    const refitted = this.mech !== null && this.lastSlot !== null;
    this.mech?.dispose();
    const shadow = this.picture.level.shadowMap > 0;
    this.mech = new Mech(choice, { shadow, decals: true });
    this.table.add(this.mech.rig.root);
    this.print = refitted ? { slot: MODEL_SLOT[slot], age: 0 } : null;
  }

  /** Puts the part the panel shows in the close-up. */
  private show({ world, partId }: BayShot): void {
    if (this.part?.id === partId) return;
    this.part?.loose.dispose();
    const part = partId === null ? undefined : world.content.parts.get(partId);
    this.part = part ? { id: part.id, loose: new LoosePart(looseOf(part)) } : null;
    if (this.part) this.display.add(this.part.loose.root);
  }

  /** Follows your drag, and faces the slot you pick. */
  private turnTable({ slot, turn }: BayShot, dt: number): void {
    if (slot !== this.lastSlot) {
      // The nearest whole turn, so that it never spins right round.
      const target = FACING[slot] - turn.yaw;
      this.facing = target + Math.round((this.yaw - FACING[slot]) / (2 * Math.PI)) * 2 * Math.PI;
      this.lastSlot = slot;
    }
    if (!turn.dragging && Math.abs(turn.velocity) > 0.0004) {
      turn.yaw += turn.velocity * Math.min(1, dt * 60);
      turn.velocity *= Math.exp(-dt * 4);
    }
    const time = turn.dragging ? 1 / 22 : 1 / 5.5;
    this.yaw += (this.facing + turn.yaw - this.yaw) * closed(dt, time);
    this.tilt += (TILT + turn.pitch - this.tilt) * closed(dt, 0.12);
    this.table.rotation.y = this.yaw + (turn.dragging ? 0 : Math.sin(this.time * 0.35) * 0.05);
    this.mech?.pose(this.time, dt);
    const { left = null, right = null, back = null } = this.mech?.parts ?? {};
    for (const part of [left, right, back]) if (part) animateParts(part, this.time, dt, 1);
  }

  /** Places the camera so that the mech fills its box on the page. */
  private aim({ mechBox, width, height }: BayShot): void {
    const { camera, tilt } = this;
    const visible = Math.max(
      (FIT_HEIGHT * height) / Math.max(1, mechBox.height),
      (FIT_WIDTH * height) / Math.max(1, mechBox.width),
    );
    const distance = visible / 2 / Math.tan((FOV * Math.PI) / 360);
    camera.aspect = width / height;
    camera.setViewOffset(
      width,
      height,
      width / 2 - (mechBox.x + mechBox.width / 2),
      height / 2 - (mechBox.y + mechBox.height / 2),
      width,
      height,
    );
    camera.position.set(0, LOOK_AT + Math.sin(tilt) * distance, Math.cos(tilt) * distance);
    camera.lookAt(0, LOOK_AT, 0);
    camera.updateMatrixWorld();
  }

  /** Lights the slot you picked, darkens what is offline, and prints a part just fitted. */
  private light({ world, slot }: BayShot, printTime: number, dt: number): void {
    const { mech } = this;
    if (!mech) return;
    if (this.print) {
      this.print.age += dt;
      if (this.print.age >= printTime) this.print = null;
    }
    const { build, armour } = world.player;
    for (const [name, at] of Object.entries(MODEL_SLOT) as [SlotName, MechSlot][]) {
      this.lit[at] +=
        (Number(name === slot && build[name] !== null) - this.lit[at]) * closed(dt, 0.1);
      const skin = mech.skinOf(at);
      if (!skin) continue;
      skin.selected = this.lit[at];
      skin.offline = armour.offline[name] ? 1 : 0;
      if (this.print?.slot === at) skin.cut((this.print.age / printTime) * MECH_TOP, 'below');
      else skin.uncut();
    }
    // The core's own head, where no head is fitted, goes with the core but keeps its eye dark.
    if (build.head === null) {
      mech.rig.skins.head.selected = this.lit.core * 0.5;
      mech.rig.skins.head.offline = 0.6;
    }
  }

  /** Hangs the close-up in front of the camera, over its box on the page. */
  private hang({ partBox, width, height, offline }: BayShot, dt: number): void {
    this.display.visible = this.part !== null && partBox.width > 0 && partBox.height > 0;
    if (!this.part || !this.display.visible) return;
    const { camera, display } = this;
    const { loose } = this.part;
    const { root, skin, choice } = loose;
    const distance = camera.position.distanceTo(ahead.set(0, LOOK_AT, 0)) * NEARER;
    const x = ((partBox.x + partBox.width / 2) / width) * 2 - 1;
    const y = 1 - ((partBox.y + partBox.height / 2) / height) * 2;
    ray.set(x, y, 0.5).unproject(camera).sub(camera.position).normalize();
    camera.getWorldDirection(ahead);
    display.position.copy(camera.position).addScaledVector(ray, distance / ray.dot(ahead));
    const pixel = (2 * distance * Math.tan((FOV * Math.PI) / 360)) / height;
    const fit = Math.min(partBox.width * 0.94, partBox.height * 1.7) * pixel;
    display.scale.setScalar(fit / loose.size);
    const sway = Math.sin(this.time * 0.55) * DISPLAY_SWAY;
    if ('form' in choice) {
      const { tilt, yaw, roll, turn } = PART_FORMS[choice.form].display;
      display.rotation.set(tilt, 0, roll);
      root.rotation.set(turn, yaw + sway, 0, 'YXZ');
    } else {
      display.rotation.set(0.12, 0, 0);
      root.rotation.set(0, 0.55 + sway, 0);
      // A torso or a pair of legs is as tall as it is wide.
      display.scale.multiplyScalar(0.6);
    }
    skin.selected = offline ? 0 : 1;
    skin.offline = offline ? 1 : 0;
    if (loose.part) animateParts(loose.part, this.time, dt, 0.5);
  }

  dispose(): void {
    this.mech?.dispose();
    this.part?.loose.dispose();
    this.floor.dispose();
    this.lights.key.dispose();
  }
}
