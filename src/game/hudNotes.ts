import type { Tuning } from '../config/tuning';
import type { Tier } from '../data/partBase';
import type { Point } from '../data/schemas';
import { offlineSlots } from '../sim/armour';
import { SLOT_NAMES, type SlotName } from '../sim/build';
import { isActive, isElite, warmupMsOf, type Enemy } from '../sim/enemy';
import { bossOf, type Run } from '../sim/runState';
import { salvageInReach, type Salvage } from '../sim/salvage';
import { STEP_MS } from '../sim/time';
import type { World } from '../sim/world';
import type { StageView } from '../stage/space';

/**
 * The short words the HUD puts by things, worked out free of Phaser so that
 * they can be tested: a boss's card, an elite's trait, a part going offline,
 * the part on the floor nearest you, and the line over the prompt. What a
 * room paid is in paidNote.ts.
 */

/** Where a point of the room is in the view's pixels, at the height of the bullets. */
export const viewPoint = (view: StageView, at: Point): Point => ({
  x: view.width / 2 + (at.x - view.x) * view.zoom,
  y: view.height / 2 + (at.y - view.y) * view.zoom,
});

/** From 0 to 1: in over `inMs` from the start, out over `outMs` before the end, `left` ms from it. */
export const fade = (age: number, left: number, inMs: number, outMs: number): number =>
  Math.max(0, Math.min(inMs > 0 ? age / inMs : 1, outMs > 0 ? left / outMs : 1, 1));

/** A boss while it warms up: its name, how far through it is from 0 to 1, and how long it has been and has left, in ms. */
export interface BossCard {
  readonly name: string;
  readonly share: number;
  readonly age: number;
  readonly left: number;
}

/** The card for the boss that is warming up, or null once it is awake or while there is none. */
export function bossCard(world: World): BossCard | null {
  const boss = bossOf(world);
  const { run } = world;
  if (!boss || !run || run.ended || isActive(boss, world.tuning.enemies)) return null;
  const total = warmupMsOf(boss, world.tuning.enemies);
  const age = boss.age * STEP_MS;
  return {
    name: boss.def.name.toUpperCase(),
    share: total > 0 ? age / total : 1,
    age,
    left: total - age,
  };
}

/**
 * How long the name of the sector you have come to has been up, in ms. It waits
 * out the dark on the way there, and all that holds the world: behind the
 * launch and a landing the HUD is not to be seen.
 */
export class SectorNote {
  private run: Run | null = null;
  private sector = -1;
  private age = 0;

  update(run: Run, held: boolean, ms: number): number {
    if (this.run !== run || this.sector !== run.sector) {
      this.run = run;
      this.sector = run.sector;
      this.age = 0;
    } else if (!held && !run.transition) this.age += ms;
    return this.age;
  }
}

/** An elite's traits, to show by it. */
export interface TraitTag {
  readonly enemy: Enemy;
  readonly text: string;
  readonly alpha: number;
}

/** Names each elite's trait for a moment, from the first frame it is in the room. */
export class TraitTags {
  private readonly told = new WeakSet<Enemy>();
  private readonly left = new Map<Enemy, number>();

  update(enemies: readonly Enemy[], ms: number, look: Tuning['runHud']): TraitTag[] {
    const here = new Set(enemies);
    for (const enemy of enemies) {
      if (isElite(enemy) && !this.told.has(enemy)) {
        this.told.add(enemy);
        this.left.set(enemy, look.traitMs);
      }
    }
    const tags: TraitTag[] = [];
    for (const [enemy, left] of this.left) {
      const now = left - ms;
      if (now <= 0 || !here.has(enemy)) {
        this.left.delete(enemy);
        continue;
      }
      this.left.set(enemy, now);
      const alpha = fade(look.traitMs - now, now, look.fadeInMs, look.fadeOutMs);
      const text = enemy.traits.map(({ name }) => name.toUpperCase()).join(', ');
      tags.push({ enemy, text, alpha });
    }
    return tags;
  }
}

const SLOT_WORDS: Readonly<Record<SlotName, string>> = {
  core: 'CORE',
  legs: 'LEGS',
  leftArm: 'LEFT ARM',
  rightArm: 'RIGHT ARM',
  head: 'HEAD',
  back: 'BACK PART',
};

/** A part that has gone offline, to say so by its mark. */
export interface OfflineNote {
  readonly slot: SlotName;
  readonly text: string;
  readonly alpha: number;
}

/** Notices each part as it goes offline, and keeps its note up for a while. Several stack up, the newest first. */
export class OfflineNotes {
  private armour: World['player']['armour'] | null = null;
  private last: Record<SlotName, boolean> | null = null;
  private notes: { slot: SlotName; left: number }[] = [];

  update(world: World, ms: number, look: Tuning['runHud']): OfflineNote[] {
    const { armour, build } = world.player;
    // A new mech, as when the sandbox resets, starts with nothing to say.
    if (armour !== this.armour) {
      this.armour = armour;
      this.last = null;
      this.notes = [];
    }
    const now = new Set(offlineSlots(armour));
    for (const slot of SLOT_NAMES) {
      if (this.last && now.has(slot) && !this.last[slot] && build[slot] !== null) {
        this.notes.unshift({ slot, left: look.offlineMs });
      }
      // A part that is repaired takes its note with it.
      if (!now.has(slot)) this.notes = this.notes.filter((note) => note.slot !== slot);
    }
    this.last = { ...armour.offline };
    this.notes = this.notes.filter((note) => (note.left -= ms) > 0);
    return this.notes.map(({ slot, left }) => ({
      slot,
      text: `${SLOT_WORDS[slot]} OFFLINE`,
      alpha: fade(look.offlineMs - left, left, look.fadeInMs, look.fadeOutMs),
    }));
  }
}

const TIER_WORDS: Readonly<Record<Tier, string>> = {
  civil: 'CIVIL',
  military: 'MILITARY',
  prototype: 'PROTOTYPE',
  veil: 'VEIL-TOUCHED',
};

/** The part on the floor nearest the mech, if one is within `reach`, with its name and tier, and whether it has a modifier. */
export function nearPart(
  world: World,
  reach: number,
): { item: Salvage; name: string; tier: string; modified: boolean } | null {
  const item = salvageInReach(world.floor, world.player, reach);
  const part = item && world.content.parts.get(item.partId);
  if (!item || !part) return null;
  return { item, name: part.name, tier: TIER_WORDS[part.tier], modified: part.mod !== undefined };
}

const COUNT_WORDS = ['', 'ONE', 'TWO', 'THREE'];

/**
 * The line that stands over the prompt, or ''. In a salvage bay while its
 * offers stand: how many there really are. At the lift: how many parts on
 * the room's floor it will leave behind.
 */
export function footLine(world: World): string {
  const { run, floor, player, tuning } = world;
  if (!run || run.ended || world.refit) return '';
  let offers = 0;
  for (const { offer } of floor.items) if (offer) offers += 1;
  if (offers > 0) {
    if (offers === 1) return 'TAKE THE PART ON OFFER';
    return `TAKE ONE OF ${COUNT_WORDS[offers] ?? offers}`;
  }
  const { lift } = run;
  if (!lift || Math.hypot(lift.x - player.x, lift.y - player.y) > tuning.run.liftRadius) return '';
  const left = floor.items.length;
  if (left === 0) return '';
  return `${left} ${left === 1 ? 'part' : 'parts'} on the floor will be left behind`;
}
