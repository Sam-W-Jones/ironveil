import type {
  Ease,
  MachineKey,
  PathKey,
  PoseChange,
  PoseDef,
  PoseKey,
  StanceKind,
} from '../../data/sceneSchemas';
import { ACT_PARTS, createAct, type Act } from '../../models/act';

/** Reads a scene's keys at any time between them. All of it is pure: the same time gives the same answer. */

/** How far past the mark a spring goes, and how many times it swings. */
const SPRING = { decay: 5.2, turns: 1.6 };

/** How far along the way to a key something is, `t` of the time to it, from 0 to 1. */
export function eased(ease: Ease, t: number): number {
  if (t >= 1) return 1;
  if (t <= 0) return 0;
  switch (ease) {
    case 'line':
      return t;
    case 'fall':
      return t * t;
    case 'brake':
      return 1 - (1 - t) ** 2.4;
    case 'smooth':
      return t * t * (3 - 2 * t);
    case 'hit':
      return 1 - (1 - t) ** 4;
    case 'spring':
      return 1 - Math.exp(-SPRING.decay * t) * Math.cos(t * SPRING.turns * Math.PI * 2) * (1 - t);
    case 'jump':
      return 0;
  }
}

/** The key before a time and the one after it, and how far it is between them. */
export function between<K extends { readonly at: number; readonly ease: Ease }>(
  keys: readonly K[],
  time: number,
): { from: K; to: K; share: number } | null {
  const first = keys[0];
  if (!first) return null;
  let from = first;
  for (const to of keys) {
    if (to.at > time) {
      const share = to === from ? 0 : eased(to.ease, (time - from.at) / (to.at - from.at));
      return { from, to, share };
    }
    from = to;
  }
  return { from, to: from, share: 0 };
}

type Numbers<K> = { [P in keyof K]: K[P] extends number ? P : never }[keyof K];

/** The keys' numbers at a time, written into `out`: the first key's before it, and the last one's after it. */
export function sample<
  K extends { readonly at: number; readonly ease: Ease },
  N extends Numbers<K>,
>(
  keys: readonly K[],
  names: readonly N[],
  time: number,
  out: Record<N, number>,
): Record<N, number> {
  const found = between(keys, time);
  if (!found) return out;
  const { from, to, share } = found;
  for (const name of names) out[name] = mix(Number(from[name]), Number(to[name]), share);
  return out;
}

export const PATH_NUMBERS = [
  'ahead',
  'side',
  'up',
  'joined',
  'faces',
  'along',
  'turn',
  'pitch',
  'roll',
] as const satisfies readonly Numbers<PathKey>[];
export type PathPoint = Record<(typeof PATH_NUMBERS)[number], number>;

export const createPathPoint = (): PathPoint => ({
  ...{ ahead: 0, side: 0, up: 0, joined: 0, along: 0, faces: 0, turn: 0, pitch: 0, roll: 0 },
});

export const MACHINE_NUMBERS = [
  'crouch',
  'nod',
  'tip',
  'head',
  'lights',
  'glow',
  'shown',
  'litFrom',
  'litTo',
  'sunk',
] as const satisfies readonly Numbers<MachineKey>[];
export type MachinePoint = Record<(typeof MACHINE_NUMBERS)[number], number>;

/** A machine that stands as it does in play. */
export const createMachinePoint = (): MachinePoint => ({
  ...{ crouch: 0, nod: 0, tip: 0, head: 0 },
  ...{ lights: 1, glow: 0, shown: 1, litFrom: 0, litTo: 1, sunk: 0 },
});

/** Whether an actor walks at a time, rather than being carried. */
export const walksAt = (keys: readonly PathKey[], time: number): boolean => {
  const found = between(keys, time);
  return found !== null && found.from !== found.to && found.to.walk;
};

/** Every number of a pose, on legs of one kind, and with left and right swapped if it is mirrored. */
export function poseAct(def: PoseDef, stance: StanceKind, mirrored: boolean): Act {
  const act = createAct();
  put(act, def);
  const other = stance === 'plain' ? undefined : def[stance];
  if (other) put(act, other);
  return mirrored ? mirror(act) : act;
}

function put(act: Act, change: PoseChange): void {
  for (const part of ACT_PARTS) Object.assign(act[part], change[part] ?? {});
}

/** The same pose with its left and its right swapped. What turns to a side turns to the other. */
export function mirror(act: Act): Act {
  const { hips, chest, head, leftArm, rightArm, leftLeg, rightLeg, base } = act;
  return {
    hips: { ...hips, side: -hips.side, tip: -hips.tip, turn: -hips.turn },
    chest: { ...chest, tip: -chest.tip, turn: -chest.turn },
    head: { ...head, tip: -head.tip, turn: -head.turn },
    leftArm: rightArm,
    rightArm: leftArm,
    leftLeg: rightLeg,
    rightLeg: leftLeg,
    base,
  };
}

/** A pose at a time, with its numbers ready. */
export interface ActKey {
  readonly at: number;
  readonly ease: Ease;
  readonly act: Act;
}

export const actKeys = (
  keys: readonly PoseKey[],
  poses: ReadonlyMap<string, PoseDef>,
  stance: StanceKind,
  mirrored: boolean,
): ActKey[] =>
  keys.map(({ at, ease, pose }) => ({
    at,
    ease,
    act: poseAct(poses.get(pose) ?? {}, stance, mirrored),
  }));

/**
 * The pose at a time, written into `out`. The arms and the head run a little
 * late, by `lag` of the scene, as they hang from what moves them: that is
 * most of what makes a body look heavy.
 */
export function sampleAct(keys: readonly ActKey[], time: number, lag: number, out: Act): Act {
  for (const part of ACT_PARTS) {
    const late = part.endsWith('Arm') ? lag : part === 'head' ? lag * 1.6 : 0;
    const found = between(keys, time - late);
    if (!found) continue;
    const { from, to, share } = found;
    const [a, b, into] = [from.act[part], to.act[part], out[part]] as Record<string, number>[];
    if (!a || !b || !into) continue;
    for (const name of Object.keys(into)) into[name] = mix(a[name] ?? 0, b[name] ?? 0, share);
  }
  return out;
}

const mix = (a: number, b: number, share: number): number => a + (b - a) * share;
