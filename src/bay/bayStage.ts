import { Box3, Group } from 'three';
import type { Tuning } from '../config/tuning';
import { Mech, sameMech, type MechSlot } from '../models/mech';
import { animateParts } from '../models/motion';
import type { SlotName } from '../sim/build';
import type { World } from '../sim/world';
import { closed } from '../stage/footwork';
import { MODEL_SLOT, wearOf } from '../stage/wear';
import { coast } from './bayDrag';
import type { Box, Turn } from './bayView';
import { CloseUp, type CloseUpReport } from './closeUp';
import { PairLines } from './pairLines';
import type { BayJoin } from './pairsInfo';
import { LOOK_AT, type Studio } from './studio';

/** How far the camera looks down, in radians, before you drag it. */
const TILT = 0.055;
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
const MECH_TOP = 13;
/** As high as a mech may be, in model units, and stay clear of the hint along the top. One with a gun on its back, or a back part on its shoulder, is higher. */
const FITS_TOP = 11.1;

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
  /** The fitted parts that work together. */
  readonly joins: readonly BayJoin[];
}

/** The refit bay in 3D: your mech on a turntable in a dark studio, and the part in hand beside its panel. */
export class BayStage {
  /** Everything the bay puts in the studio. */
  private readonly root = new Group();
  private readonly table = new Group();
  private readonly closeUp = new CloseUp();
  private readonly lines = new PairLines();
  /** The size of the page the last frame was drawn for. */
  private page = { width: 0, height: 0 };
  private measured: { at: number; box: CloseUpReport | null } = { at: -Infinity, box: null };
  private mech: Mech | null = null;
  /** How many times as high as fits it is, at least 1, and what the camera stands back for now: 0 before the first look. */
  private tall = 1;
  private standsAt = 0;
  /** Whether it was built to cast and catch shadows. */
  private shadow = false;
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

  constructor(private readonly studio: Studio) {
    this.root.add(this.table, this.closeUp.root);
    this.table.add(this.lines.root);
  }

  /** Starts a visit: the mech turns in from the side. */
  open(): void {
    this.yaw = this.facing - 1.1;
    this.lastSlot = null;
    this.print = null;
    this.standsAt = 0;
  }

  draw(shot: BayShot, tuning: Tuning, dt: number): void {
    this.time += dt;
    this.studio.stand(this.root);
    this.wear(shot);
    this.closeUp.show(shot.world, shot.partId);
    this.turnTable(shot, dt);
    const more = this.tall - this.standsAt;
    this.standsAt += this.standsAt === 0 ? more : more * closed(dt, 0.25);
    const { mechBox: box, width: w, height: h } = shot;
    this.studio.aim(box, w, h, this.tilt, LOOK_AT * this.standsAt, this.standsAt);
    this.light(shot, tuning.refit.printMs / 1000, dt);
    if (this.mech) this.lines.draw(this.mech, shot.joins, this.time);
    this.page = { width: shot.width, height: shot.height };
    const { partBox, width, height, offline } = shot;
    this.closeUp.hang(this.studio, partBox, width, height, offline, this.time, dt);
    this.studio.draw(tuning, dt);
  }

  /** Builds the mech again after a refit, and prints the part that changed. */
  private wear({ world, slot }: BayShot): void {
    const choice = wearOf(world.player.build, world.content);
    const { shadow } = this.studio;
    const same = this.mech !== null && sameMech(this.mech.choice, choice);
    if (same && this.shadow === shadow) return;
    const refitted = !same && this.mech !== null && this.lastSlot !== null;
    this.mech?.dispose();
    this.shadow = shadow;
    this.mech = new Mech(choice, { shadow, decals: true });
    this.table.add(this.mech.rig.root);
    this.mech.rig.root.updateMatrixWorld(true);
    this.tall = Math.max(1, new Box3().setFromObject(this.mech.rig.root).max.y / FITS_TOP);
    this.print = refitted ? { slot: MODEL_SLOT[slot], age: 0 } : null;
  }

  /** Follows your drag, and faces the slot you pick. */
  private turnTable({ slot, turn }: BayShot, dt: number): void {
    if (slot !== this.lastSlot) {
      // The nearest whole turn, so that it never spins right round.
      const target = FACING[slot] - turn.yaw;
      this.facing = target + Math.round((this.yaw - FACING[slot]) / (2 * Math.PI)) * 2 * Math.PI;
      this.lastSlot = slot;
    }
    coast(turn, dt);
    const time = turn.dragging ? 1 / 22 : 1 / 5.5;
    this.yaw += (this.facing + turn.yaw - this.yaw) * closed(dt, time);
    this.tilt += (TILT + turn.pitch - this.tilt) * closed(dt, 0.12);
    this.table.rotation.y = this.yaw + (turn.dragging ? 0 : Math.sin(this.time * 0.35) * 0.05);
    this.mech?.pose(this.time, dt);
    for (const part of Object.values(this.mech?.parts ?? {}))
      if (part) animateParts(part, this.time, dt, 1);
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

  /** Where the part in the close-up is on the page, for the browser tests. */
  partBounds(): CloseUpReport | null {
    const now = performance.now();
    // It walks every vertex, and a test may ask often.
    if (now - this.measured.at > 250 || this.measured.box?.partId !== this.closeUp.shownId) {
      const { width, height } = this.page;
      this.measured = { at: now, box: this.closeUp.bounds(this.studio, width, height) };
    }
    return this.measured.box;
  }

  dispose(): void {
    this.mech?.dispose();
    this.closeUp.dispose();
    this.lines.dispose();
  }
}
