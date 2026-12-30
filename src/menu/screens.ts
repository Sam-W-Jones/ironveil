import { el } from '../bay/bayDom';
import type { InputNames } from '../input/names';
import type { WaitingRun } from '../save/saves';
import { frame } from './dom';
import type { MenuScreen } from './menuHost';
import { entry } from './rows';
import { clockText } from './summaryModel';
import { GAME_NAME } from './wording';

/** The title and the pause menu: short lists over the picture. */

export interface TitleAsks {
  resume(): void;
  begin(): void;
  codex(): void;
  settings(): void;
  /** The How to play page. */
  how(): void;
}

/** What the title says under its list. */
export interface TitleFacts {
  /** The run left in progress, or null. */
  readonly waiting: WaitingRun | null;
  readonly runs: number;
  readonly wins: number;
  /** The fastest win, in steps, or null. */
  readonly best: number | null;
  /** False when the browser lets the game keep nothing. */
  readonly keeps: boolean;
  /** The highest threat level won with each build that has won. */
  readonly levels: readonly { readonly name: string; readonly level: number }[];
}

/** `facts` is asked each time the title comes to the top, since a run may have ended since. */
export function titleScreen(asks: TitleAsks, facts: () => TitleFacts): MenuScreen {
  const { root, body } = frame('title', GAME_NAME);
  const enter = (): void => {
    const { waiting, runs, wins, best, keeps, levels } = facts();
    const list = el('nav', 'menu-list', { 'aria-label': 'Menu' });
    if (waiting) {
      const { sector, sectors, place, steps, level } = waiting;
      const threat = level > 0 ? `, threat ${level}` : '';
      const note = `Sector ${sector} of ${sectors}, ${place}, ${clockText(steps)}${threat}`;
      list.append(entry('Continue', asks.resume, note));
    }
    list.append(
      entry('New run', asks.begin),
      entry('How to play', asks.how, 'The aim, armour, heat and the controls'),
      entry('Codex', asks.codex, 'Every part and enemy you have met'),
      entry('Settings', asks.settings),
    );
    const foot = el('p', 'menu-foot');
    foot.textContent = !keeps
      ? 'This browser lets the game keep nothing, so runs are lost when the page closes.'
      : runs === 0
        ? ''
        : [
            `${runs} ${runs === 1 ? 'run' : 'runs'}`,
            `${wins} complete`,
            ...(best === null ? [] : [`best ${clockText(best)}`]),
          ].join(', ');
    const top = el('p', 'menu-foot menu-won');
    top.textContent =
      levels.length === 0
        ? ''
        : `Highest threat won: ${levels.map(({ name, level }) => `${name} ${level}`).join(', ')}`;
    body.replaceChildren(list, foot, top);
  };
  return { name: 'title', root, enter };
}

/** What leaving the pause menu for the title does to the run. */
function leaving(kept: boolean, inRun: boolean): string {
  if (kept) return 'The run is kept as it was when the last fight ended';
  return inRun ? 'This run is not kept: leaving ends it' : '';
}

export interface PauseAsks {
  resume(): void;
  settings(): void;
  how(): void;
  codex(): void;
  /** Back to the title, with the run kept. */
  leave(): void;
  /** Ends the run for good. */
  end(): void;
}

/** `kept` says whether leaving keeps the run: the sandbox and a run from a link are not kept. */
export function pauseScreen(
  asks: PauseAsks,
  names: () => InputNames,
  kept: () => boolean,
  inRun: () => boolean,
  /** The threat level the run is played at. */
  level: () => number,
): MenuScreen {
  const { root, body } = frame('pause', 'PAUSED');
  const enter = (): void => {
    const list = el('nav', 'menu-list', { 'aria-label': 'Menu' });
    const end = entry('End the run', () => {
      // The first press asks, and the second does it: there is no way back from this one.
      if (end.classList.contains('sure')) asks.end();
      else ask(true);
    });
    const ask = (sure: boolean): void => {
      end.classList.toggle('sure', sure);
      const words = sure ? 'Press again to end the run' : 'End the run';
      end.querySelector('.menu-label')!.textContent = words;
    };
    // Going elsewhere is an answer too: the next press asks afresh. A finger
    // leaves as it lifts, just before its press counts, so only a mouse does.
    end.addEventListener('blur', () => ask(false));
    end.addEventListener('pointerleave', ({ pointerType }) => {
      if (pointerType === 'mouse') ask(false);
    });
    list.append(
      entry('Resume', asks.resume, names().back),
      entry('How to play', asks.how),
      entry('Settings', asks.settings),
      entry('Codex', asks.codex),
      entry('Leave to the title', asks.leave, leaving(kept(), inRun())),
    );
    if (inRun()) list.append(end);
    const threat = el('p', 'menu-foot menu-threat-now');
    threat.textContent = inRun() && level() > 0 ? `Threat level ${level()}` : '';
    body.replaceChildren(list, threat);
  };
  return { name: 'pause', root, enter, back: asks.resume };
}
