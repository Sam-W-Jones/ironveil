import { PerspectiveCamera, Vector3 } from 'three';
import type { Actor, LookDef, ShotDef } from '../../data/sceneSchemas';
import { isHome } from '../../data/sceneContent';
import { depthOf, viewDirection, type Space, type StageView } from '../space';
import type { Tuning } from '../../config/tuning';
import type { Smear } from '../../models/glow';
import { leftOf } from '../../models/linger';
import type { Lens } from '../staging';
import type { Blocking } from './blocking';
import { CameraSmear } from './smear';
import { eased } from './track';
import { wayAt } from './ways';

const NO_SMEAR: Smear = [0, 0, 0, 0];
const RADIANS = Math.PI / 180;
/** The lens on the way home, at its end: so long that the picture has hardly any depth, as the fight's has none. */
const HOME_LENS = 1.6;

/** The last moment of a shot is just before the next: there may be a cut to another place in between. */
const LAST = 1e-6;

/** One way of looking: at a point of the stage, from a side and a height, taking in so much. Lengths are in stage pixels. */
interface View {
  readonly at: Vector3;
  /** How far off that it turns its eye, from where it stands. */
  readonly glance: Vector3;
  /** The turn about the vertical, and the height, of the camera as seen from what it looks at, in radians. */
  round: number;
  over: number;
  /** How much of the stage the picture's height takes in there. */
  tall: number;
  lens: number;
  tilt: number;
}

const createView = (): View => ({
  at: new Vector3(),
  glance: new Vector3(),
  round: 0,
  over: 0,
  tall: 100,
  lens: 40,
  tilt: 0,
});

/** What the camera has to know of the moment it shows. */
export interface CameraPlace {
  readonly space: Space;
  readonly unit: number;
  /** Where an actor has its place on the stage's floor, and then `share` of the way it has gone from there at `time`. */
  readonly along: (who: Actor, share: number, time: number) => Vector3;
  /** What the fight's own camera would show now. */
  readonly play: StageView;
}

/**
 * The camera of a scripted scene. Unlike the fight's, it stands in the room,
 * low and near, and sees with depth. It ends where the fight's camera is:
 * by then its lens is so long that the two show the same picture.
 */
export class SceneCamera {
  readonly camera = new PerspectiveCamera(40, 16 / 9, 1, 4000);
  /** The way it looks, and what is up in its picture: for marks that face it. */
  readonly ahead = new Vector3();
  readonly up = new Vector3();
  private readonly from = createView();
  private readonly to = createView();
  private readonly now = createView();
  private readonly shaken = new Vector3();
  private readonly drag = new CameraSmear();
  /** What the shot goes by: on the way home, the place it left. */
  private readonly goesBy = new Vector3();
  private shown = -1;
  /** Whether this picture has nothing to do with the last. */
  private cut = true;

  constructor(
    private readonly shots: readonly ShotDef[],
    private readonly blocking: Blocking,
    /** Without movement: each shot stands where it ends, and the way home is a cut. */
    private readonly still: boolean,
  ) {
    if (still) this.shots = shots.filter((shot) => isHome(shot) || shot.still);
  }

  /** When the way home begins, as a share of the scene: 1 if it never does. */
  get homeAt(): number {
    const last = this.shots.at(-1);
    return isHome(last) ? last.at : 1;
  }

  /** Its shots but for the way home, with when each begins and ends, as shares of the scene, and whom it shows. */
  views(): { at: number; until: number; who: Actor }[] {
    return this.shots.flatMap((shot, i) =>
      isHome(shot) ? [] : [{ at: shot.at, until: this.shots[i + 1]?.at ?? 1, who: shot.who }],
    );
  }

  /** How far it is on its way home, from 0 to 1. */
  homeShare(time: number): number {
    const last = this.shots.at(-1);
    if (!isHome(last) || time <= last.at) return 0;
    return eased(last.ease, (time - last.at) / Math.max(1e-6, 1 - last.at));
  }

  /** What its lens does to the picture, the last of which was drawn `dt` seconds ago and lingers for so many ms. */
  open(dt: number, lingers: number, { shutterMs, mostSmear }: Tuning['scenes']): Lens {
    const frames = dt > 0 ? shutterMs / 1000 / dt : 0;
    const { still, drag, camera, goesBy, now, cut } = this;
    const smear = still ? NO_SMEAR : drag.take(camera, goesBy, now.tall, frames, mostSmear);
    return { smear, linger: cut ? 0 : leftOf(lingers, dt * 1000) };
  }

  /** Aims it for `time`, a share of the scene. `shake` throws it off by so many stage pixels. With `cut` over 0, the way home begins with a cut to that share of it. */
  aim(time: number, place: CameraPlace, shake: { x: number; y: number }, cut = 0): void {
    const { shots, now, from, to } = this;
    const i = Math.max(0, shots.filter(({ at }) => at <= time).length - 1);
    const shot = shots[i];
    if (!shot) return;
    const before = shots[i - 1];
    this.goBy(shot, before, time, place);
    // Into the way home there is no cut, but where it is asked for.
    this.cut = i !== this.shown && !(isHome(shot) && cut === 0 && !this.still);
    if (this.cut) this.drag.forget();
    this.shown = i;
    if (isHome(shot)) {
      if (before && !isHome(before))
        this.shotView(before, 1, this.still ? shot.at : time, place, from);
      this.playView(place, to);
      mixView(from, to, this.still ? 1 : cut + (1 - cut) * this.homeShare(time), now);
    } else {
      const end = shots[i + 1]?.at ?? 1;
      const share = this.still
        ? 1
        : eased(shot.ease, (time - shot.at) / Math.max(1e-6, end - shot.at));
      // Without movement, it stands from the first where it would come to rest.
      this.shotView(shot, share, this.still ? end - LAST : time, place, now);
    }
    this.point(now, place.play, shake);
  }

  private goBy(shot: ShotDef, before: ShotDef | undefined, time: number, place: CameraPlace): void {
    const { goesBy, drag } = this;
    if (!isHome(shot)) {
      goesBy.copy(place.along(shot.who, shot.follow, time));
    } else if (before && !isHome(before) && this.shown !== this.shots.length - 1) {
      goesBy.copy(place.along(before.who, 0, time));
      drag.regard(goesBy);
    }
  }

  private shotView(
    shot: Exclude<ShotDef, { home: true }>,
    share: number,
    time: number,
    { unit, along }: CameraPlace,
    out: View,
  ): void {
    const { mirrored, forward, round } = wayAt(this.blocking, shot.at);
    const sign = mirrored ? -1 : 1;
    const end: LookDef = { ...shot.from, ...shot.to };
    const mix = (a: number, b: number): number => a + (b - a) * share;
    const look = (axis: 0 | 1 | 2): number => mix(shot.from.look[axis], end.look[axis]) * unit;
    const [side, up, ahead] = [look(0) * sign, look(1), look(2)];
    const [sin, cos] = [Math.sin(forward), Math.cos(forward)];
    out.at.set(sin * ahead + cos * side, up, cos * ahead - sin * side);
    out.at.add(along(shot.who, shot.follow, time));
    out.glance.set(0, 0, 0);
    if (shot.turns > 0) {
      out.glance.copy(along(shot.who, 1, time)).sub(along(shot.who, 0, time));
      out.glance.multiplyScalar(shot.turns);
    }
    out.round = forward + (sign * mix(shot.from.round, end.round) + round) * RADIANS;
    out.over = mix(shot.from.over, end.over) * RADIANS;
    out.tall = shot.from.frame * (end.frame / shot.from.frame) ** share * unit;
    out.lens = mix(shot.from.lens, end.lens);
    out.tilt = sign * mix(shot.from.tilt, end.tilt) * RADIANS;
  }

  /** The fight's own view, as this camera would have to stand to see it. */
  private playView({ space, play }: CameraPlace, out: View): void {
    const { y, z } = viewDirection(space);
    out.at.set(play.x, space.plane, depthOf(space, play.y));
    out.glance.set(0, 0, 0);
    out.round = 0;
    out.over = Math.atan2(-y, -z);
    out.tall = play.height / play.zoom;
    out.lens = HOME_LENS;
    out.tilt = 0;
  }

  private point(
    { at, glance, round, over, tall, lens, tilt }: View,
    play: StageView,
    shake: { x: number; y: number },
  ): void {
    const { camera, ahead, up, shaken } = this;
    const far = tall / 2 / Math.tan((lens * RADIANS) / 2);
    ahead.set(
      -Math.sin(round) * Math.cos(over),
      -Math.sin(over),
      -Math.cos(round) * Math.cos(over),
    );
    camera.up.set(0, 1, 0);
    camera.position.copy(at).addScaledVector(ahead, -far);
    shaken.copy(at).add(glance);
    camera.lookAt(shaken);
    ahead.copy(shaken).sub(camera.position).normalize();
    if (tilt !== 0) camera.rotateZ(tilt);
    camera.updateMatrixWorld();
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    shaken.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(shake.x);
    camera.position.add(shaken).addScaledVector(up, shake.y);
    camera.fov = lens;
    camera.aspect = play.width / play.height;
    // A long lens stands far off, and needs its depth where the room is.
    camera.near = Math.max(6, far * 0.12, far - 1400);
    camera.far = far + 2200;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
}

/** Goes from one way of looking to another, the short way round. Sizes go by equal shares, so that it never lurches. */
function mixView(from: View, to: View, share: number, out: View): void {
  const mix = (a: number, b: number): number => a + (b - a) * share;
  const turn = Math.atan2(Math.sin(to.round - from.round), Math.cos(to.round - from.round));
  out.at.lerpVectors(from.at, to.at, share);
  out.glance.lerpVectors(from.glance, to.glance, share);
  out.round = from.round + turn * share;
  out.over = mix(from.over, to.over);
  out.tall = from.tall * (to.tall / from.tall) ** share;
  out.lens = from.lens * (to.lens / from.lens) ** share;
  out.tilt = mix(from.tilt, to.tilt);
}
