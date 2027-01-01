import { check, ContentError } from './checks';
import type { FormId } from './modelIds';
import {
  SceneFileSchema,
  YOURS,
  type PoseDef,
  type SceneDef,
  type SceneKind,
  type ShotDef,
} from './sceneSchemas';
import scenesFile from './scenes.json';

/** Every scripted scene, by its id, the poses they share, by their names, and the weapons some shots stand back for. */
export interface SceneBook {
  readonly long: ReadonlySet<FormId>;
  readonly poses: ReadonlyMap<string, PoseDef>;
  readonly scenes: ReadonlyMap<string, SceneDef>;
}

/** Checks the scenes file: what the schema cannot see is that times run on, and that every name is of something there is. */
export function parseScenes(file: unknown): SceneBook {
  const { long, poses, scenes } = check('scenes.json', SceneFileSchema, file);
  const byId = new Map<string, SceneDef>();
  for (const scene of scenes) {
    const wrong = (what: string): never => {
      throw new ContentError(`scenes.json: ${scene.id}: ${what}`);
    };
    if (byId.has(scene.id)) wrong('the id is used twice');
    byId.set(scene.id, scene);
    for (const [who, part] of Object.entries(scene.cast)) {
      inOrder(part.path, `the path of ${who}`, wrong);
      inOrder(part.pose, `the poses of ${who}`, wrong);
      inOrder(part.machine, `the machine keys of ${who}`, wrong);
      for (const { pose } of part.pose) {
        if (pose !== YOURS && !(pose in poses)) wrong(`there is no pose "${pose}"`);
      }
    }
    for (const { path, prop } of scene.props) inOrder(path, `the path of the ${prop}`, wrong);
    checkShots(scene, wrong);
    for (const falls of [scene.falls, scene.secondFalls]) {
      if (falls && (scene.kind !== 'end' || falls[1] <= falls[0])) {
        wrong('only an end has a fall, and it must end after it begins');
      }
    }
    if (scene.kind !== 'landing' && !scene.boss) wrong('it does not say whose it is');
    if (scene.first && (scene.kind !== 'landing' || scene.unfit.length > 0)) {
      wrong('only a landing that suits all legs can begin every run');
    }
    for (const cue of scene.cues) {
      if ('until' in cue && cue.until !== undefined && cue.until <= cue.at) {
        wrong(`the ${cue.kind} at ${cue.at} ends before it begins`);
      }
      if ('who' in cue && cue.on !== 'mark' && cue.on !== 'prop' && !scene.cast[cue.who]) {
        wrong(`the ${cue.kind} at ${cue.at} is on ${cue.who}, who is not in the scene`);
      }
      if ('on' in cue && cue.on === 'prop' && scene.props.length === 0) {
        wrong(`the ${cue.kind} at ${cue.at} is on a prop, and there is none`);
      }
    }
  }
  for (const { id, like } of scenes) {
    if (like !== undefined && !byId.has(like)) {
      throw new ContentError(`scenes.json: ${id}: there is no scene "${like}" for it to be like`);
    }
  }
  return { long: new Set(long), poses: new Map(Object.entries(poses)), scenes: byId };
}

function inOrder(keys: readonly { at: number }[], what: string, wrong: (what: string) => never) {
  keys.forEach(({ at }, i) => {
    if (i > 0 && at <= (keys[i - 1]?.at ?? 0)) wrong(`${what} goes back in time at ${at}`);
  });
}

function checkShots({ shots, cast, kind }: SceneDef, wrong: (what: string) => never): void {
  inOrder(shots, 'the camera', wrong);
  if (shots[0]?.at !== 0) wrong('the first shot must begin at 0');
  if (isHome(shots[0])) wrong('it cannot begin on the way home');
  if (shots.slice(0, -1).some(isHome)) wrong('only the last shot may go home');
  // A scene the fight goes on from must give the view back.
  if (kind !== 'end' && !isHome(shots.at(-1))) wrong('the last shot must go home');
  if (!shots.some((shot) => !isHome(shot) && shot.still)) wrong('no shot is shown standing still');
  for (const shot of shots) {
    if (!isHome(shot) && shot.follow > 0 && !cast[shot.who]) {
      wrong(`the shot at ${shot.at} follows ${shot.who}, who is not in the scene`);
    }
  }
}

export const isHome = (shot: ShotDef | undefined): shot is Extract<ShotDef, { home: true }> =>
  shot !== undefined && 'home' in shot;

/** The scenes of one kind, in the file's order, or the one that belongs to a boss. */
export const scenesOf = ({ scenes }: SceneBook, kind: SceneKind): SceneDef[] =>
  [...scenes.values()].filter((scene) => scene.kind === kind);

/** The landing every run begins with, if there is one. */
export const firstLanding = (book: SceneBook): SceneDef | null =>
  scenesOf(book, 'landing').find(({ first }) => first) ?? null;

export const sceneFor = (book: SceneBook, kind: SceneKind, boss: string): SceneDef | null =>
  scenesOf(book, kind).find((scene) => scene.boss === boss) ?? null;

/** The scenes shipped with the game. Throws if they are invalid. */
export const loadBuiltInScenes = (): SceneBook => parseScenes(scenesFile);
