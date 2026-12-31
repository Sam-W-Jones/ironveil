import { Vector3 } from 'three';
import type { Tuning } from '../../config/tuning';
import type { SceneBook } from '../../data/sceneContent';
import type { Actor, SceneDef, ShotDef } from '../../data/sceneSchemas';
import type { Rect } from '../../data/schemas';
import { depthOf, type Space, type StageView } from '../space';
import type { Blocking } from './blocking';
import { Cast, type Homes } from './cast';
import { distanceTo, shareOfFrame } from './inTheWay';
import { SceneCamera, type CameraPlace } from './sceneCamera';

/** At how many moments of a shot it is looked at what stands in its way, and of the way home whether what did can be seen. */
const LOOKS = 16;
const LOOKS_HOME = 48;
/** The last moment of a shot, just before the next. */
const LAST = 1e-6;

/** A scene as it stands in a room, for one of the ways it may go. */
export interface Blocked {
  readonly scene: SceneDef;
  readonly poses: SceneBook['poses'];
  readonly blocking: Blocking;
  /** Its shots, for the way it is blocked. */
  readonly shots: readonly ShotDef[];
  readonly space: Space;
  /** Where everyone is by the simulation. */
  readonly homes: Homes;
  /** Whose place is the scene's mark. */
  readonly mark: Actor;
  readonly tuning: Tuning;
  /** The blocks that stand in the room, any of which may be left out of the picture. */
  readonly cover: readonly Rect[];
  /** Only the part of it that is shown to those who have seen it. */
  readonly brief: boolean;
  /** Without a moving camera, for those who asked for less movement. */
  readonly still: boolean;
}

/** The scene's mark, on the stage's floor. */
export function markOf({ homes, mark, space }: Blocked): Vector3 {
  const { x, y } = homes[mark] ?? { x: 0, y: 0 };
  return new Vector3(x, 0, depthOf(space, y));
}

export const castOf = (show: Blocked): Cast => {
  const { scene, poses, homes, blocking, space, tuning } = show;
  return new Cast(scene, poses, homes, blocking, space, tuning.stage.modelScale, markOf(show));
};

/** What a showing leaves out. It looks through a camera of its own, before the picture's does. */
export function leftOutOf(show: Blocked): LeftOut {
  const { scene, shots, blocking, space, tuning, cover, brief, still } = show;
  const cast = castOf(show);
  const place = { space, unit: tuning.stage.modelScale, along: cast.along.bind(cast) };
  const eye = new SceneCamera(shots, blocking, still);
  return new LeftOut({ eye, place }, cover, tuning, brief ? scene.brief : 0);
}

/** A camera to look about with, and what it has to know. */
interface Scout {
  readonly eye: SceneCamera;
  readonly place: Omit<CameraPlace, 'play'>;
}

/**
 * The blocks of a room that stand in the way of a scene's camera: nearer to
 * it than what it shows, and over more than a small part of the picture. It
 * leaves them out from its first moment to its last shot, and they come back
 * on the way home, while they are out of the picture. Where one never is,
 * the way home begins with a cut, part of the way along.
 */
export class LeftOut {
  /** How far along the way home it begins: over 0, there is a cut to there from the last shot. */
  cut = 0;
  private readonly out: ReadonlySet<Rect>;
  /** When each comes back, once the way home is known. */
  private back: ReadonlyMap<Rect, number> | null = null;
  private time = 0;

  constructor(
    private readonly scout: Scout,
    cover: readonly Rect[],
    private readonly tuning: Tuning,
    /** When this showing begins, as a share of the scene. */
    from = 0,
  ) {
    this.out = inTheWayOf(scout, cover, tuning, from);
  }

  get blocks(): ReadonlySet<Rect> {
    return this.out;
  }

  /** Whether the picture is without this one now. */
  has(rect: Rect): boolean {
    if (!this.out.has(rect)) return false;
    return !this.back || this.time < (this.back.get(rect) ?? 0);
  }

  /** Moves on to `time`. `play` is what the fight's own camera would show. */
  follow(time: number, play: StageView): void {
    this.time = time;
    if (this.back || this.out.size === 0 || time < this.scout.eye.homeAt) return;
    this.back = this.unseen(play);
    if (![...this.back.values()].includes(NEVER)) return;
    // After a cut there is nothing to wait for.
    this.cut = this.tuning.scenes.homeCut;
    this.back = new Map();
  }

  /** The last moment of the way home at which each is out of the picture. */
  private unseen(play: StageView): Map<Rect, number> {
    const { eye, place } = this.scout;
    const { homeAt } = eye;
    const back = new Map([...this.out].map((rect) => [rect, NEVER]));
    for (let i = 0; i <= LOOKS_HOME; i++) {
      const at = homeAt + ((1 - homeAt) * i) / LOOKS_HOME;
      eye.aim(at, { ...place, play }, STILL);
      for (const rect of this.out) {
        if (shareOfFrame(rect, place.space, eye.camera) === 0) back.set(rect, at);
      }
    }
    return back;
  }
}

const NEVER = Infinity;
const STILL = { x: 0, y: 0 };

/** Which of these stand in the way at any moment of any shot from `from` on, but for the way home. */
function inTheWayOf(
  { eye, place }: Scout,
  cover: readonly Rect[],
  { scenes, view }: Tuning,
  from: number,
): Set<Rect> {
  const out = new Set<Rect>();
  const { coverNear, coverShare } = scenes;
  const play = { ...{ x: 0, y: 0, zoom: 1 }, ...{ width: view.width, height: view.height } };
  for (const { at, until, who } of eye.views()) {
    for (let i = 0; i <= LOOKS; i++) {
      const time = at + ((until - LAST - at) * i) / LOOKS;
      if (time < from) continue;
      eye.aim(time, { ...place, play }, STILL);
      const { position } = eye.camera;
      const shown = place.along(who, 1, time);
      const far = Math.hypot(shown.x - position.x, shown.z - position.z) * coverNear;
      for (const rect of cover) {
        if (out.has(rect) || distanceTo(rect, place.space, position) > far) continue;
        if (shareOfFrame(rect, place.space, eye.camera) > coverShare) out.add(rect);
      }
    }
  }
  return out;
}
