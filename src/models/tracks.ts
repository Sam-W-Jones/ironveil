import { Group, Mesh, type Object3D } from 'three';
import { addMeshes, type Baked, type MeshOptions } from './bake';
import { buildingPiece } from './hung';
import type { Kit } from './kit';
import type { MachineMotion } from './machine';
import type { Skin } from './skin';
import { finish, type InSteps } from './steps';

/** The tracks of a machine that crawls: the same short track, one at each corner, each turning by itself. */
export interface MachineTracks {
  readonly seed: number;
  /** Where each stands under the body: x to its left, z ahead. */
  readonly at: readonly { readonly x: number; readonly z: number }[];
  /** How far the belt goes round before it looks the same again, in model units. */
  readonly pitch: number;
  /** What holds a belt up, about the point on the floor under its middle, running along z. */
  readonly pod: (kit: Kit) => void;
  /** The belt and the wheels in it, `share` of a pitch on from where they began. */
  readonly belt: (kit: Kit, share: number) => void;
}

/**
 * How many ways a belt is drawn on its way from one link to the next. The
 * links are rigid and the wheels turn with them, so the whole belt is one
 * mesh that swaps its shape rather than a dozen that move.
 */
const PHASES = 6;

interface TrackShapes {
  readonly pod: Baked;
  readonly belts: readonly Baked[];
}

const baked = new WeakMap<MachineTracks, TrackShapes>();

/** Builds a track's shapes a little at a time, if they have not been. */
export function* buildingTracks(tracks: MachineTracks): InSteps<TrackShapes> {
  const kept = baked.get(tracks);
  if (kept) return kept;
  const pod = yield* buildingPiece(tracks.seed, tracks.pod);
  const belts: Baked[] = [];
  for (let i = 0; i < PHASES; i++) {
    // The same seed for each, so that no panel jumps about as they swap.
    belts.push(yield* buildingPiece(tracks.seed + 1, (kit) => tracks.belt(kit, i / PHASES)));
  }
  // Someone may have needed them, and built a set of their own, in the meantime.
  const shapes = baked.get(tracks) ?? { pod, belts };
  baked.set(tracks, shapes);
  return shapes;
}

/** Slower than this over the ground, in model units a second, a track stands: it does not run, or turn another way. */
const STANDING = 0.6;
/** How long a track takes to swing about two thirds of the way to a new course, in seconds. */
const SWING = 0.055;

/** One track, for whoever shows what it does to the floor. */
export interface TrackState {
  /** Where it stands on the floor, in the machine's own units and directions. */
  readonly x: number;
  readonly z: number;
  /** The way it runs, about the vertical, over the floor rather than from the hull. */
  heading: number;
  /** How fast it runs, forward along `heading` or back, in model units a second. */
  pace: number;
  /** How fast it is dragged sideways instead, as it still turns to its course. */
  skid: number;
}

interface Track extends TrackState {
  readonly node: Object3D;
  readonly belt: Mesh;
  /** How far round its belt has gone, in pitches. */
  run: number;
}

/**
 * Short tracks that turn to their own courses. The simulation may send the
 * machine any way at once, and a track only runs along itself, so each swings
 * round to the way the floor goes by under it, by the shorter way: it is as
 * good at running backward. Turning on the spot, they stand across its
 * corners. Until one has come round it is dragged, which `skid` says.
 */
export class Tracks {
  /** What each is doing, in the order of `at`. */
  readonly all: readonly Track[];
  /** The side whose tracks have seized, 1 for its left and -1 for its right, or 0: they do not run or turn, and are dragged along. */
  seized: 1 | -1 | 0 = 0;
  private readonly belts: readonly Baked[];
  private readonly pitch: number;
  private yaw: number | null = null;

  constructor(model: MachineTracks, skin: Skin, root: Object3D, options: MeshOptions) {
    const { pod, belts } = baked.get(model) ?? finish(buildingTracks(model));
    this.belts = belts;
    this.pitch = model.pitch;
    this.all = model.at.map(({ x, z }) => {
      const node = new Group();
      node.position.set(x, 0, z);
      addMeshes(pod, skin, node, options);
      addMeshes(belts[0], skin, node, { ...options, decals: false });
      const belt = node.children[node.children.length - 1] as Mesh;
      root.add(node);
      return { x, z, node, belt, run: 0, heading: 0, pace: 0, skid: 0 };
    });
  }

  /** Points them all the way the machine faces, for one set down at once. */
  land(yaw: number): void {
    this.yaw = null;
    for (const track of this.all) Object.assign(track, { heading: yaw, pace: 0, skid: 0 });
    this.turn(yaw);
  }

  /** Runs on by `dt` seconds under a machine that moves as `motion` says. */
  roll({ yaw, vx, vz }: MachineMotion, dt: number): void {
    const last = this.yaw ?? yaw;
    this.yaw = yaw;
    if (dt > 0) {
      const spin = Math.atan2(Math.sin(yaw - last), Math.cos(yaw - last)) / dt;
      const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
      for (const track of this.all) {
        // Where it is from the middle, over the floor, and how fast the floor goes by there.
        const outX = track.x * cos + track.z * sin;
        const outZ = track.z * cos - track.x * sin;
        this.follow(track, vx + spin * outZ, vz - spin * outX, dt);
      }
    }
    this.turn(yaw);
  }

  private follow(track: Track, overX: number, overZ: number, dt: number): void {
    const stuck = this.seized !== 0 && Math.sign(track.x) === this.seized;
    const pace = Math.hypot(overX, overZ);
    if (pace > STANDING && !stuck) {
      const off = Math.atan2(overX, overZ) - track.heading;
      // Half a turn is as good as none.
      const least = off - Math.PI * Math.round(off / Math.PI);
      track.heading += least * (1 - Math.exp(-dt / SWING));
    }
    const [sin, cos] = [Math.sin(track.heading), Math.cos(track.heading)];
    const along = overX * sin + overZ * cos;
    // The hull comes round ever more slowly, and never quite stops: its tracks do.
    track.pace = stuck || pace <= STANDING ? 0 : along;
    track.skid = stuck ? pace : Math.abs(overX * cos - overZ * sin);
    track.run += (track.pace * dt) / this.pitch;
    track.run -= Math.floor(track.run);
  }

  private turn(yaw: number): void {
    for (const { node, belt, heading, run } of this.all) {
      node.rotation.y = heading - yaw;
      belt.geometry = this.belts[Math.floor(run * PHASES) % PHASES].geometry;
    }
  }
}
