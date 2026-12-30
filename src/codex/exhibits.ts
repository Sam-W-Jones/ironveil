import { Box3, Group, Mesh, Vector3 } from 'three';
import { LOOK_AT } from '../bay/studio';
import type { Tuning } from '../config/tuning';
import type { Content } from '../data/content';
import type { MeshOptions } from '../models/bake';
import { LoosePart } from '../models/loosePart';
import { animateParts } from '../models/motion';
import { PART_FORMS } from '../models/partForms';
import type { Skin } from '../models/skin';
import { makeBody, type EnemyBody, type Standing } from '../stage/enemyBody';
import { looseOf } from '../stage/salvageActors';
import { isPair, STANCES } from '../stage/stances';
import type { CodexKind } from './codexModel';

/** How long the longest side of a part is drawn, in the studio's units: a mech is 11 high. */
const PART_SIZE = 8.6;
/** A torso, a head or a pair of legs is as tall as it is wide. */
const BODY_SIZE = 7.2;
/** How bright its lit pieces are, of what they are on a mech: this large, they would drown the rest. */
const PART_HEAT = 0.6;
/** The most of the studio an enemy fills, whichever way it is turned, in the same units. */
const ENEMY_HEIGHT = 9.6;
const ENEMY_WIDTH = 9.6;
/** The most air under one that flies, so that its shadow is in the picture too. */
const HOVER = 1.8;

const STANDING: Standing = { x: 0, z: 0, yaw: 0, aim: 0, rooted: false, crouch: 0 };
/**
 * How two that belong together stand: one with its gun out and one with its
 * blade, and far apart to the eye at the turn a page opens at.
 */
const PAIR: readonly Standing[] = [
  { ...STANDING, x: 2.5, z: 1.4, stance: STANCES.gun },
  { ...STANDING, x: -2.5, z: -1.4, stance: STANCES.blade },
];

const point = new Vector3();

/** One model on show. */
export interface Exhibit {
  readonly root: Group;
  /** The height the camera should look at, to have it in the middle. */
  readonly middle: number;
  /** Turns it to `yaw`, and moves what moves on it by `dt` seconds. */
  pose(yaw: number, time: number, dt: number): void;
  dispose(): void;
}

/** What to build: a part or an enemy, and how to show it. */
export interface Subject {
  readonly kind: CodexKind;
  readonly id: string;
  /** Whether you have met it. What you have not is a flat dark shape. */
  readonly known: boolean;
}

/** Builds the model for a page, or null for an id that is not in the content. */
export function exhibitOf(
  { kind, id, known }: Subject,
  content: Content,
  shadow: boolean,
  tuning: Tuning,
): Exhibit | null {
  // Its lettering would give a part away.
  const mesh: MeshOptions = { shadow, decals: known };
  const paint = (skin: Skin, tint: string, selected: number): void => {
    skin.setTint(tint);
    skin.selected = selected;
    if (known) return;
    // A hit's flash covers everything a model shows but its outline.
    skin.setFlashColour('#ffffff', tuning.codex.shade);
    skin.flash = 1;
  };
  if (kind === 'parts') {
    const part = content.parts.get(id);
    if (!part) return null;
    const loose = new LoosePart(looseOf(part), mesh);
    loose.skin.heat = PART_HEAT;
    paint(loose.skin, '#ffffff', 1);
    return partExhibit(loose);
  }
  const enemy = content.enemies.get(id);
  if (!enemy) return null;
  const places = isPair(enemy) ? PAIR : [STANDING];
  const standing = places.map((at, i) => ({ body: makeBody(enemy, content, mesh, i > 0), at }));
  for (const { body } of standing) {
    body.skins.forEach((skin) => paint(skin, enemy.model.tint, 0));
  }
  return enemyExhibit(standing, tuning.walk);
}

/** A part hangs in the air, tipped the way the refit bay hangs it. */
function partExhibit(loose: LoosePart): Exhibit {
  const root = new Group();
  const { choice } = loose;
  const { tilt, yaw, roll, turn } =
    'form' in choice
      ? PART_FORMS[choice.form].display
      : { tilt: 0.12, yaw: 0.55, roll: 0, turn: 0 };
  root.add(loose.root);
  root.position.y = LOOK_AT;
  root.rotation.set(tilt, 0, roll);
  root.scale.setScalar(('form' in choice ? PART_SIZE : BODY_SIZE) / loose.size);
  return {
    root,
    middle: LOOK_AT,
    pose: (at, time, dt) => {
      loose.root.rotation.set(turn, yaw + at, 0, 'YXZ');
      if (loose.part) animateParts(loose.part, time, dt, 0.5);
    },
    dispose: () => {
      loose.dispose();
      root.removeFromParent();
    },
  };
}

/** How far the furthest point of a model is from the line it turns about. */
function reachOf(root: Group): number {
  let most = 0;
  root.updateWorldMatrix(false, true);
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const { geometry, matrixWorld } = node as Mesh;
    const { position } = geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(matrixWorld);
      most = Math.max(most, Math.hypot(point.x, point.z));
    }
  });
  return most;
}

/** An enemy stands on the floor as it does in a fight, at whatever size fills the picture. A pair stands there together. */
function enemyExhibit(
  standing: readonly { readonly body: EnemyBody; readonly at: Standing }[],
  walk: Tuning['walk'],
): Exhibit {
  const root = new Group();
  const all = new Group();
  for (const { body, at } of standing) {
    body.land(at);
    // A mech raises its guns as it takes its stance, and is measured once it has.
    for (let i = 0; i < 60; i++) body.pose(at, 0, 1 / 60, walk);
    all.add(body.root);
  }
  const { min, max } = new Box3().setFromObject(all, true);
  const tall = max.y - min.y;
  const reach = reachOf(all);
  const scale = Math.min(ENEMY_HEIGHT / tall, ENEMY_WIDTH / (2 * reach));
  const air = Math.min(HOVER, min.y * scale);
  root.scale.setScalar(scale);
  root.position.y = air - min.y * scale;
  root.add(all);
  return {
    root,
    middle: air + (tall / 2) * scale,
    pose: (yaw, time, dt) => {
      root.rotation.y = 0.5 + yaw;
      standing.forEach(({ body, at }, i) => body.pose(at, time + i, dt, walk));
    },
    dispose: () => {
      for (const { body } of standing) body.dispose();
      root.removeFromParent();
    },
  };
}
