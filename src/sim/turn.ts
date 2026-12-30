import type { Content } from '../data/content';
import type { Rect, RoomTemplate } from '../data/schemas';
import type { MapRoom, Turn } from './map';
import type { Rng } from './rng';

/**
 * Layouts turned over (plan, Phase 9). A plain fight and an elite room may
 * have their layout flipped left to right, top to bottom, both or neither, by
 * the run's seed, so a layout seldom looks the same twice. The start, the
 * bays and the bosses are never turned: they keep what they have to teach.
 */

/** How a map room's layout is turned. Both are always drawn, so what one room gets never moves another's. */
export function turnOf(turns: Rng, kind: MapRoom['kind'], chance: number): Turn {
  const flipX = turns.next() < chance;
  const flipY = turns.next() < chance;
  return kind === 'fight' || kind === 'elite' ? { flipX, flipY } : { flipX: false, flipY: false };
}

/**
 * The layout a map room is played in: its template, turned. Everything on
 * the floor turns together, and every list keeps its order, since a broken
 * crate is remembered by its place in its list.
 */
export function roomOf(content: Content, room: MapRoom): RoomTemplate {
  const template = content.rooms.get(room.templateId);
  // parseContent refuses a sector that names a missing room.
  if (!template) throw new Error(`no "${room.templateId}" room`);
  return turnRoom(template, room.turn);
}

/** A template turned over. The template itself when there is nothing to turn. */
export function turnRoom(room: RoomTemplate, { flipX, flipY }: Turn): RoomTemplate {
  if (!flipX && !flipY) return room;
  const { width, height } = room;
  const rect = (block: Rect): Rect => ({
    ...block,
    x: flipX ? width - block.x - block.w : block.x,
    y: flipY ? height - block.y - block.h : block.y,
  });
  const point = <P extends { x: number; y: number }>(spot: P): P => ({
    ...spot,
    x: flipX ? width - spot.x : spot.x,
    y: flipY ? height - spot.y : spot.y,
  });
  return {
    ...room,
    cover: room.cover.map(rect),
    ...(room.crates && { crates: room.crates.map(rect) }),
    playerStart: point(room.playerStart),
    ...(room.bay && {
      bay: { bench: rect(room.bay.bench), stands: room.bay.stands.map(point) },
    }),
    ...(room.lift && { lift: point(room.lift) }),
  };
}
