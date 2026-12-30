import type { Tuning } from '../config/tuning';
import { SIGN_WORDS, signColour, type SignId } from '../game/signs';
import { keyName, type Bindings, type KeyLayout } from '../input/bindings';
import { inputNames } from '../input/names';

/**
 * What the How to play page says, worked out as plain data. The numbers come
 * from tuning.ts and the keys from the player's own bindings, so the page
 * never disagrees with the game, whatever the debug panel or the settings did.
 */

/** A heading and what is said under it. */
export interface Passage {
  readonly heading: string;
  readonly lines: readonly string[];
  /** Signs to draw under the lines, each with what it means. */
  readonly signs?: readonly SignRow[];
}

/** One of the map's signs, and what it says of a room. */
export interface SignRow {
  readonly sign: SignId;
  readonly colour: string;
  readonly text: string;
}

/** One action, and what does it on each device. */
export interface ControlRow {
  readonly action: string;
  readonly keys: string;
  readonly pad: string;
}

export interface HowToPlay {
  /** The two columns of the page. */
  readonly columns: readonly [readonly Passage[], readonly Passage[]];
  readonly controls: readonly ControlRow[];
}

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const word = (n: number): string => WORDS[n] ?? String(n);

/** A number to one place, without a nought after the point. */
const num = (n: number): string => String(Math.round(n * 10) / 10);
/** "twice as long", "3 times as long". */
const timesAsLong = (n: number): string => (n === 2 ? 'twice as long' : `${num(n)} times as long`);
/** A short time in seconds, to two places. */
const seconds = (ms: number): string => `${Math.round(ms / 10) / 100} s`;
const percent = (share: number): string => `${Math.round(share * 100)}%`;

/** The keys and buttons for each action: the player's own, and the mouse and arrow keys that never change. */
export function controlRows(keys: Bindings, layout?: KeyLayout | null): ControlRow[] {
  const mine = inputNames('keys', keys, layout);
  const pad = inputNames('pad', keys, layout);
  return [
    { action: 'Walk', keys: `${mine.walk}, or the arrow keys`, pad: pad.walk },
    { action: 'Aim', keys: 'Mouse', pad: 'Right stick' },
    { action: 'Fire', keys: mine.fire, pad: pad.fire },
    { action: 'Dash', keys: `${mine.dash}, or right mouse button`, pad: `${pad.dash}, or RB` },
    { action: 'Back part', keys: mine.ability, pad: pad.ability },
    { action: 'Use or pick up', keys: mine.interact, pad: pad.interact },
    { action: 'Codex', keys: keyName(keys.codex, layout), pad: 'View' },
    { action: 'Pause', keys: 'Esc', pad: 'Menu' },
  ];
}

/** The signs in reading order, two to a row, with the shorter lines on the left. */
const SIGN_ORDER: readonly SignId[] = [
  'arms',
  'repair',
  'frame',
  'elite',
  'systems',
  'bay',
  'cache',
  'boss',
  'scrap',
];

/** What the signs say, in the words the doors use. */
const signRows = (tuning: Tuning): SignRow[] =>
  SIGN_ORDER.map((sign) => {
    const { word: name, line } = SIGN_WORDS[sign];
    const text = `${name}: ${line.charAt(0).toLowerCase()}${line.slice(1)}`;
    return { sign, colour: signColour(sign, tuning), text };
  });

/** The page: `sectors` is how many a run has. */
export function howToPlay(
  tuning: Tuning,
  keys: Bindings,
  sectors: number,
  layout?: KeyLayout | null,
): HowToPlay {
  const { offline, heat, weight, run, armour, prizes, graze, scrap } = tuning;
  const mine = inputNames('keys', keys, layout);
  const pips = (n: number): string => `${word(n)} ${n === 1 ? 'pip' : 'pips'}`;
  const left: Passage[] = [
    {
      heading: 'The aim',
      lines: [
        `Clear the fight in each room: its doors open when you win it. The boss is in the room at the far end of the sector, and a run has ${word(sectors)} sectors. Beat the last boss to finish the run.`,
        'After a boss falls, take its parts, then the lift to the next sector. A win opens a harder threat level for its build, which changes some of the rules below.',
      ],
    },
    {
      heading: 'Armour, and parts going offline',
      lines: [
        `Hits take armour pips first, and a hit leaves you safe for ${num(armour.hitInvulnMs / 1000)} s. With none left, each hit knocks one working part offline, picked at random. The core goes last, and with every part offline the next hit destroys the mech.`,
        `Offline, an arm fires one weak shot, at most ${num(offline.armFireRate)} a second. Legs walk at ${percent(offline.legsSpeedShare)} speed and wait ${timesAsLong(offline.legsCooldownScale)} between dashes. A core holds ${percent(offline.coreHeatShare)} of its heat, so the arms overheat sooner. A head or back part does nothing.`,
        `Clearing a room mends ${pips(run.clearPips)}, and a boss room ${percent(run.bossMendShare)} of your pips, never a part. A repair prize brings back one offline part and mends ${pips(prizes.repairPips)} more, or every pip with nothing offline. A salvage bay's bench repairs everything, once.`,
      ],
    },
    {
      heading: 'The map, and the signs at the doors',
      lines: [
        'In the corner: a bright room is where you are, a dim one you have been in, an outline one is beyond a door you have not opened. A sign shows what is there:',
      ],
      signs: signRows(tuning),
    },
  ];
  const right: Passage[] = [
    {
      heading: 'Refitting',
      lines: [
        `When a fight is over, ${mine.interact} opens the refit bay on a part on the floor. Pick a slot, browse its parts and fit one with Enter. The part it replaces goes on the floor.`,
        `A part needs power, and weight over what your legs carry slows you by ${percent(weight.slowPerUnit)} a point. In a salvage bay or an elite room take one of the offers: the others go.`,
        `Press ${mine.strip} twice there to strip a part from the floor for scrap. For ${num(scrap.upgradeCost)} scrap a part takes one of its two upgrades: press ${mine.upgrade.join(' or ')} twice.`,
      ],
    },
    {
      heading: 'Heat',
      lines: [
        `Each shot adds heat. When the bar is full both arms lock for ${num(heat.lockoutMs / 1000)} s. Your parts add a standing load that the bar never cools below.`,
        `Stop firing for ${seconds(heat.restMs)} and it drains ${num(heat.restCool)} times as fast, so easing off beats a lock.`,
        `A near miss, by a bullet that passes close to your hitbox, sheds ${num(graze.heat)} heat and takes ${seconds(graze.rechargeMs)} off your back part's recharge.`,
      ],
    },
  ];
  return { columns: [left, right], controls: controlRows(keys, layout) };
}
