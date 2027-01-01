import type { Tuning } from '../config/tuning';
import type { PartDef, PrizeId } from '../data/schemas';
import { SLOT_NAMES, type SlotName } from '../sim/build';
import { currentRoom, type Run } from '../sim/runState';
import type { World } from '../sim/world';
import { wordMs } from '../ui/wordsRule';
import { fade } from './hudNotes';
import { SIGN_WORDS } from './signs';

/** What a won room's prize was, to say so for a while in the line over the prompt. */
export interface PaidLine {
  readonly text: string;
  readonly alpha: number;
}

/** The prizes that are parts. */
type PartPrize = Exclude<PrizeId, 'repair' | 'scrap'>;

/** The kinds of part each prize pays in. */
const PAYS_IN: Readonly<Record<PartPrize, readonly PartDef['slot'][]>> = {
  arms: ['arm'],
  frame: ['core', 'legs'],
  systems: ['head', 'back'],
  cache: ['arm', 'core', 'legs', 'head', 'back'],
};

const SLOT_WORDS: Readonly<Record<SlotName, string>> = {
  core: 'core',
  legs: 'legs',
  leftArm: 'left arm',
  rightArm: 'right arm',
  head: 'head',
  back: 'back part',
};

/** The mech and the floor as they were when last looked at. */
interface Before {
  readonly run: Run;
  readonly roomId: number;
  readonly fighting: boolean;
  /** The id the next part to drop would have had. */
  readonly nextId: number;
  readonly lost: number;
  readonly scrap: number;
  readonly offline: Readonly<Record<SlotName, boolean>>;
}

/**
 * Notices a room being won, and says what its prize came to: the parts by
 * name, or what a repair mended. It goes by what changed since the frame
 * before, so it never says a thing that did not happen.
 */
export class PaidNote {
  private before: Before | null = null;
  private note: {
    readonly run: Run;
    readonly roomId: number;
    text: string;
    left: number;
    total: number;
  } | null = null;

  update(
    world: World,
    ms: number,
    look: Tuning['runHud'],
    words: Tuning['words'],
  ): PaidLine | null {
    const { run, floor, player } = world;
    if (!run) return null;
    const { before } = this;
    const here = before?.run === run && before.roomId === run.roomId;
    if (here && before.fighting && run.phase === 'cleared') {
      const text = paidText(world, run, before);
      // It says what stands to be taken, so it is up for as long as the room's prize was named before, or the words take to read if more.
      const total = Math.max(look.paidMs, wordMs(text, words));
      this.note = text ? { run, roomId: run.roomId, text, left: total, total } : null;
    } else if (this.note) {
      this.note.left -= ms;
    }
    this.before = {
      run,
      roomId: run.roomId,
      fighting: run.phase === 'fighting',
      nextId: floor.nextId,
      lost: player.armour.lost,
      scrap: run.scrap,
      offline: { ...player.armour.offline },
    };
    const { note } = this;
    if (!note || note.left <= 0 || note.run !== run || note.roomId !== run.roomId) {
      this.note = null;
      return null;
    }
    const alpha = fade(note.total - note.left, note.left, words.fadeInMs, words.fadeOutMs);
    return { text: note.text, alpha };
  }
}

/** What the prize was, by its sign's name, or '' for a room without one. */
function paidText(world: World, run: Run, before: Before): string {
  const { prize } = currentRoom(run);
  if (!prize) return '';
  if (prize === 'scrap') return `SCRAP: ${run.scrap - before.scrap}`;
  const what = prize === 'repair' ? mended(world, before) : partsPaid(world, prize, before);
  return what && `${SIGN_WORDS[prize].word.toUpperCase()}: ${what}`;
}

function mended({ player }: World, before: Before): string {
  const { armour, build } = player;
  const back = SLOT_NAMES.filter(
    (slot) => before.offline[slot] && !armour.offline[slot] && build[slot] !== null,
  ).map((slot) => `${SLOT_WORDS[slot]} working again`);
  const pips = before.lost - armour.lost;
  if (pips > 0) {
    const mostly = `${pips} ${pips === 1 ? 'pip' : 'pips'} mended`;
    back.push(armour.lost === 0 ? 'armour full' : mostly);
  }
  return back.join(', ') || 'nothing to mend';
}

/** The parts the prize left. A last enemy may drop one of its own in the same moment, but the prize comes after it. */
function partsPaid({ floor, content }: World, prize: PartPrize, { nextId }: Before): string {
  return floor.items
    .filter(({ id }) => id >= nextId)
    .flatMap(({ partId }) => content.parts.get(partId) ?? [])
    .filter(({ slot }) => PAYS_IN[prize].includes(slot))
    .slice(prize === 'cache' ? -2 : -1)
    .map(({ name }) => name)
    .join(' and ');
}
