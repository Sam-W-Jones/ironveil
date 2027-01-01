import type Phaser from 'phaser';
import { tuning } from '../config/tuning';
import type { StageView } from '../stage/space';
import type { World } from '../sim/world';
import { wordMs } from '../ui/wordsRule';
import {
  blockBox,
  markX,
  noteStep,
  placeLabel,
  rowStep,
  rowY,
  standLabels,
  type Box,
  type HudRow,
} from './hudLayout';
import {
  nearPart,
  OfflineNotes,
  TraitTags,
  viewPoint,
  type OfflineNote,
  type TraitTag,
} from './hudNotes';
import { TextPool, wordSize, type TextLook } from './hudText';

/**
 * The short words by things in the room and in the HUD: the trait of an elite
 * as it arrives, a part that has gone offline, and the name of the part on the
 * floor nearest you. They are in the HUD's lettering, with a dark edge.
 */
export class NoteView {
  private readonly traits = new TraitTags();
  private readonly offline = new OfflineNotes();
  private readonly tags: TextPool;
  private readonly marks: TextPool;
  private readonly parts: TextPool;
  /** The diamond before the name of a part with a modifier. */
  private readonly sign: Phaser.GameObjects.Graphics;
  private traitNow: TraitTag[] = [];
  private offlineNow: OfflineNote[] = [];
  /** The part whose name was last shown, how long it has been up, and the frame's time. */
  private seen: { near: NonNullable<ReturnType<typeof nearPart>>; age: number } | null = null;
  private frameMs = 0;
  /** How far across the view the notes of parts gone offline reach, as last drawn: 0 while there are none. */
  reach = 0;

  constructor(scene: Phaser.Scene, font: string) {
    this.tags = new TextPool(scene, font);
    this.marks = new TextPool(scene, font);
    this.parts = new TextPool(scene, font);
    this.sign = scene.add.graphics();
  }

  sharpen(pixels: number): void {
    for (const pool of [this.tags, this.marks, this.parts]) pool.sharpen(pixels);
  }

  /** Ages the words by a frame, and says how many notes of parts gone offline stand over the rows. */
  update(world: World, frameMs: number): number {
    const { words } = tuning;
    this.frameMs = frameMs;
    this.traitNow = this.traits.update(world.enemies, frameMs, words);
    this.offlineNow = this.offline.update(world, frameMs, words);
    return this.offlineNow.length;
  }

  /**
   * `inUse` is the space the lines at the foot of the screen, the map and the doors' signs take: a part's name keeps
   * clear of it and of the rows. `banner` is that of a large name over the room, which is soon gone: one that only has
   * room there waits for it.
   */
  draw(
    world: World,
    view: StageView,
    rows: readonly HudRow[],
    inUse: readonly Box[],
    banner: Box | null,
  ): void {
    this.drawTraits(view);
    this.drawOffline(rows);
    const taken = [blockBox(tuning, rows, this.offlineNow.length), ...inUse];
    this.drawPart(world, view, taken, banner);
  }

  /** Each elite's trait, over it, stepped apart where several stand together. */
  private drawTraits(view: StageView): void {
    const { hud, runHud: look } = tuning;
    const shown: TextLook = {
      size: wordSize(hud.labelSize),
      colour: tuning.runHud.hereColor,
      ox: 0.5,
      oy: 1,
      outline: true,
      plate: tuning.words.roomPlate,
      spacing: 1,
    };
    const tags: Phaser.GameObjects.Text[] = [];
    for (const { enemy, text, alpha } of this.traitNow) {
      const { x, y } = viewPoint(view, enemy);
      // One whose enemy is off the screen has its arrow at the edge instead.
      if (x < 0 || x > view.width) continue;
      const over = y - (enemy.def.radius * view.zoom + look.tagGap);
      tags.push(this.tags.put(tags.length, text, x, over, { ...shown, alpha }));
    }
    const high = Math.max(wordSize(hud.labelSize), ...tags.map(({ height }) => height)) + 2;
    const places = standLabels(tags, high, view.width, hud.shadePad);
    places.forEach(({ x, y }, i) => tags[i]!.setPosition(x, y));
    this.tags.hideFrom(tags.length);
  }

  /**
   * "LEFT ARM OFFLINE" and the like, in the colour the mark flashes, over the
   * row of marks: the newest nearest, the rest above it.
   */
  private drawOffline(rows: readonly HudRow[]): void {
    const { hud, runHud: look } = tuning;
    const x = markX(tuning, 0);
    const above = rowY(tuning, rows, 'PARTS') - rowStep(tuning) / 2 - look.lineGap / 2;
    const step = noteStep(tuning);
    this.reach = 0;
    this.offlineNow.forEach(({ text, alpha }, i) => {
      const note = this.marks.put(i, text, x, above - i * step, {
        size: wordSize(hud.labelSize),
        colour: tuning.words.nameColor,
        ox: 0,
        oy: 1,
        alpha,
        plate: true,
        spacing: 1,
      });
      this.reach = Math.max(this.reach, x + note.width);
    });
    this.marks.hideFrom(this.offlineNow.length);
  }

  /** The name of the nearest part on the floor, and its tier under it. */
  private drawPart(world: World, view: StageView, taken: readonly Box[], banner: Box | null): void {
    const { hud, runHud: look } = tuning;
    const now = world.refit ? null : nearPart(world, look.partReach);
    // A name is up for as long as it takes to read, though you walk on, while the part is still on the floor.
    if (now) {
      this.seen = {
        near: now,
        age: this.seen?.near.item === now.item ? this.seen.age + this.frameMs : 0,
      };
    } else if (
      this.seen &&
      (world.refit ||
        !world.floor.items.includes(this.seen.near.item) ||
        this.seen.age >= wordMs(this.seen.near.name, tuning.words))
    ) {
      this.seen = null;
    } else if (this.seen) this.seen.age += this.frameMs;
    const near = this.seen?.near;
    if (!near) {
      this.parts.hideFrom(0);
      this.sign.clear();
      return;
    }
    const p = viewPoint(view, near.item);
    const name = this.parts.put(0, near.name, p.x, 0, {
      size: wordSize(look.promptSize),
      colour: tuning.runHud.hereColor,
      ox: 0.5,
      oy: 0,
      outline: true,
      plate: tuning.words.roomPlate,
    });
    const tier = this.parts.put(1, near.tier, p.x, 0, {
      size: wordSize(hud.labelSize),
      colour: tuning.runHud.hereColor,
      ox: 0.5,
      oy: 0,
      outline: true,
      plate: tuning.words.roomPlate,
      spacing: 1,
    });
    const wide = Math.max(name.width, tier.width);
    const high = name.height + tier.height;
    const obstacles = banner ? [...taken, banner] : taken;
    const spot = placeLabel(p, wide, high, look.partDrop, obstacles, view.height);
    if (spot === null && banner) {
      this.parts.hideFrom(0);
      this.sign.clear();
      return;
    }
    const y = spot ?? Math.max(0, p.y - look.partDrop - high);
    name.setY(y);
    tier.setY(y + name.height);
    this.drawSign(near.modified, name);
  }

  /** The diamond of a part with a modifier, before its name: orange, as in the refit bay. */
  private drawSign(modified: boolean, name: Phaser.GameObjects.Text): void {
    const { runHud: look } = tuning;
    this.sign.clear();
    if (!modified) return;
    const r = look.modSize;
    const x = name.x - name.width / 2 - look.modGap - r;
    const y = name.y + name.height / 2;
    // The dark edge is a larger diamond behind.
    const diamond = (reach: number, colour: string): void => {
      this.sign.fillStyle(Number.parseInt(colour.slice(1), 16));
      this.sign.fillTriangle(x, y - reach, x + reach, y, x, y + reach);
      this.sign.fillTriangle(x, y - reach, x - reach, y, x, y + reach);
    };
    diamond(r + look.outline / 2, look.outlineColor);
    diamond(r, look.modColor);
  }
}
