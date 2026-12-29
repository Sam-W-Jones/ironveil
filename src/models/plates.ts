import { Vector3 } from 'three';
import { area, centre, clip, hullFaces, inset, type HullFace, type Point } from './hull';
import type { ModelRandom } from './random';
import type { Role } from './roles';
import type { Surface } from './surface';

/** How a hull is finished. The names are short because the forms set them on most hulls. */
export interface PlateOptions {
  /** The smallest area of a face that gets raised panels: 0.12 unless given, 0 for none at all. */
  readonly a?: number;
  /** Brightness, as a multiple of the role's colour: 1 unless given. */
  readonly v?: number;
  /** Leaves the bolts off when false. */
  readonly b?: boolean;
  /** Keeps every panel whole, with no split and no intake: for a face that carries lettering. */
  readonly plain?: boolean;
}

/** One face of a finished hull, for laying lettering on. */
export interface Plate extends HullFace {
  readonly centre: Vector3;
  readonly area: number;
  /** How far the panels stand out of the face. */
  readonly height: number;
}

/** A face while its hull is being built. */
interface Cut extends Plate {
  /** The face's outline, moved in from its edges to leave room for the chamfer. */
  readonly rim: readonly Vector3[];
}

/**
 * The panels' measurements: the gap round them, the slope of their edges,
 * half the gap where one is split, and the height lettering needs to clear
 * the tallest.
 */
const PANEL = { gap: 0.012, bevel: 0.016, split: 0.011, clearance: 0.034 } as const;

const TAU = Math.PI * 2;

/**
 * An armour plate: the hull of `points` with every edge chamfered by
 * `chamfer`, and raised panels, bolts and small intakes on its larger faces.
 * Chamfers catch the light, which is what makes a plate read as metal.
 */
export function addHull(
  surface: Surface,
  random: ModelRandom,
  role: Role,
  points: readonly Point[],
  chamfer = 0.045,
  options: PlateOptions = {},
): Plate[] {
  const hull = hullFaces(points);
  const shade = options.v ?? 1;
  const smallest = options.a ?? 0.12;
  const cuts = hull.faces.map((face): Cut => {
    const outline = face.corners.map((i) => hull.points[i]);
    const rim = inset(outline, face.normal, chamfer);
    const size = area(rim, face.normal);
    const panelled = smallest > 0 && size > smallest;
    // Seen in the gaps between panels, so a panelled face is darker.
    surface.poly(role, rim, panelled ? shade * 0.42 : shade);
    const cut = { ...face, rim, centre: centre(rim), area: size };
    const raised = panelled && addPanels(surface, random, role, cut, smallest, options);
    return { ...cut, height: raised ? PANEL.clearance : 0 };
  });
  addEdges(surface, role, cuts, shade);
  hull.points.forEach((_, i) => addCorner(surface, role, cuts, i, shade));
  return cuts;
}

/** Raises one or two panels out of a face. Returns whether there was room for any. */
function addPanels(
  surface: Surface,
  random: ModelRandom,
  role: Role,
  face: Omit<Cut, 'height'>,
  smallest: number,
  options: PlateOptions,
): boolean {
  const { normal, rim } = face;
  const shade = options.v ?? 1;
  const outline = inset(rim, normal, PANEL.gap);
  const split = face.area > smallest * 2.4 && random.next() > 0.25 && !options.plain;
  const panels = split ? splitPanel(random, outline, face) : [outline];
  let raised = false;
  for (const panel of panels) {
    if (panel.length < 3) continue;
    const size = area(panel, normal);
    if (size < 0.012) continue;
    raised = true;
    const height = 0.02 + random.next() * 0.012;
    const top = inset(panel, normal, PANEL.bevel).map((p) => p.addScaledVector(normal, height));
    const topShade = shade * (0.9 + random.next() * 0.22);
    panel.forEach((p, i) => {
      const next = (i + 1) % panel.length;
      surface.poly(role, [p, panel[next], top[next], top[i]], shade * 1.75);
    });
    surface.poly(role, top, topShade);
    if ((options.b ?? true) && size > 0.05) {
      for (const p of inset(top, normal, 0.065)) {
        if (random.next() > 0.45) addBolt(surface, p, normal);
      }
    }
    if (size > 0.22 && random.next() > 0.55 && !options.plain) {
      addIntake(surface, random, top, normal);
    }
  }
  return raised;
}

/** Cuts a panel in two, along or across its first edge and somewhere near the middle. */
function splitPanel(
  random: ModelRandom,
  outline: readonly Vector3[],
  face: Pick<Cut, 'normal' | 'centre' | 'area'>,
): Vector3[][] {
  const edge = outline[1].clone().sub(outline[0]).normalize();
  const across = random.next() > 0.45 ? edge : face.normal.clone().cross(edge);
  const shift = (random.next() - 0.5) * 0.34 * Math.sqrt(face.area);
  const at = face.centre.dot(across) + shift;
  return [clip(outline, across, at - PANEL.split, 1), clip(outline, across, at + PANEL.split, -1)];
}

/** The chamfer along every edge two faces share: brighter the sharper the edge. */
function addEdges(surface: Surface, role: Role, cuts: readonly Cut[], shade: number): void {
  const edges = new Map<string, { face: number; side: number }>();
  cuts.forEach(({ corners }, face) =>
    corners.forEach((a, side) => {
      edges.set(`${a}_${corners[(side + 1) % corners.length]}`, { face, side });
    }),
  );
  cuts.forEach((near, index) =>
    near.corners.forEach((a, i) => {
      const next = (i + 1) % near.corners.length;
      // The neighbour runs along the same edge the other way.
      const other = edges.get(`${near.corners[next]}_${a}`);
      if (!other || other.face < index) return;
      const far = cuts[other.face];
      const sharp = Math.min(1, Math.max(0, (1 - near.normal.dot(far.normal)) * 2.2));
      const farNext = (other.side + 1) % far.corners.length;
      surface.poly(
        role,
        [near.rim[next], near.rim[i], far.rim[farNext], far.rim[other.side]],
        shade * (1 + 1.1 * sharp),
      );
    }),
  );
}

/** Fills the small gap the chamfers leave at one corner of the hull. */
function addCorner(
  surface: Surface,
  role: Role,
  cuts: readonly Cut[],
  corner: number,
  shade: number,
): void {
  const meeting = cuts.filter((f) => f.corners.includes(corner));
  if (meeting.length < 3) return;
  const normal = meeting.reduce((sum, f) => sum.add(f.normal), new Vector3()).normalize();
  const ring = meeting.map((f) => f.rim[f.corners.indexOf(corner)]);
  const middle = centre(ring);
  const u = ring[0].clone().sub(middle);
  u.addScaledVector(normal, -u.dot(normal)).normalize();
  const w = normal.clone().cross(u);
  const angle = (p: Vector3): number => {
    const from = p.clone().sub(middle);
    return Math.atan2(from.dot(w), from.dot(u));
  };
  ring.sort((a, b) => angle(a) - angle(b));
  surface.poly(role, ring, shade * 2.1);
}

/** A six-sided bolt head standing on a panel. */
function addBolt(surface: Surface, at: Vector3, normal: Vector3): void {
  const guide = Math.abs(normal.y) < 0.9 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
  const u = guide.cross(normal).normalize();
  const w = normal.clone().cross(u);
  const foot: Vector3[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    foot.push(
      at
        .clone()
        .addScaledVector(u, Math.cos(a) * 0.02)
        .addScaledVector(w, Math.sin(a) * 0.02),
    );
  }
  const top = foot.map((p) => p.clone().addScaledVector(normal, 0.012));
  foot.forEach((p, i) => {
    const next = (i + 1) % 6;
    surface.poly('steel', [p, foot[next], top[next], top[i]], 0.5);
  });
  surface.poly('steel', top, 1);
}

/** Two or three small dark slots pressed into a panel, like an intake. */
function addIntake(
  surface: Surface,
  random: ModelRandom,
  panel: readonly Vector3[],
  normal: Vector3,
): void {
  const e = panel[1].clone().sub(panel[0]).normalize();
  const w = normal.clone().cross(e);
  const start = centre(panel)
    .addScaledVector(normal, 0.003)
    .addScaledVector(e, (random.next() - 0.5) * 0.16);
  const a = 0.07 + random.next() * 0.06;
  const b = 0.018;
  // The draw is made again before each slot: the third is there one time in two.
  for (let k = 0; k < 2 + (random.next() > 0.5 ? 1 : 0); k++) {
    const middle = start.clone().addScaledVector(w, k * 0.055);
    const slot = [
      [-a, -b],
      [a, -b],
      [a, b],
      [-a, b],
    ].map(([x, y]) => middle.clone().addScaledVector(e, x).addScaledVector(w, y));
    surface.poly('dark', slot, 0.35);
  }
}
