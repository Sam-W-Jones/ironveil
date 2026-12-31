import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Controls } from '../../src/game/controls';
import { SkipPress } from '../../src/game/skipPress';
import { DEFAULT_BINDINGS } from '../../src/input/bindings';
import type { PadLike } from '../../src/input/gamepad';
import { maySkip } from '../../src/input/skipping';
import { visit } from '../../src/sim/run';
import { FRAME, game, newRun, tuning } from './cutsceneGame';
import { fakePad, fakePage } from './fakePage';
import { startFight } from './runWorlds';

/** What a press does while a cutscene plays, and what is held through one: the whole way from the page to the game. */

const TRIGGER = 7;

/** The page, the controls and the cutscenes over it, joined as main.ts joins them. */
function play() {
  const page = fakePage();
  const { pad, hold } = fakePad();
  let pads: (PadLike | null)[] = [];
  const stage = game({
    hold: (on) => {
      stage.log.held = on;
      controls.rest(on);
    },
    listen: (on) => skip.wait(on),
  });
  const { cutscenes, log } = stage;
  const skip = new SkipPress(page.screen as unknown as HTMLElement, () => cutscenes.skip());
  const controls = new Controls(
    {
      gameArea: page.area as unknown as HTMLElement,
      screens: page.screen as unknown as HTMLElement,
      keys: () => DEFAULT_BINDINGS,
      pads: () => pads,
    },
    tuning.pad,
  );
  const world = newRun(3);
  /** So many frames of the game: the controls are read first, as in GameScene. */
  const frames = (count: number): void => {
    for (let i = 0; i < count; i++) {
      controls.poll(FRAME.ms, false);
      cutscenes.update(world, { ...FRAME, padPressed: controls.padPressed() });
    }
  };
  /** Lands, and goes on to the first moment of a boss's entrance. */
  const meet = (): void => {
    frames(100);
    visit(world, 0, 'boss');
    startFight(world);
    frames(1);
    expect(cutscenes.report().playing).not.toBeNull();
  };
  const plug = (on: boolean): void => void (pads = on ? [pad] : [null]);
  return { ...page, controls, cutscenes, log, frames, meet, hold, plug };
}

let now = 10_000;
beforeEach(() => void vi.spyOn(performance, 'now').mockImplementation(() => now));
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const deaf = Math.ceil(tuning.scenes.deafMs / FRAME.ms) + 1;

describe('a press that ends a cutscene', () => {
  it('is spent, and a menu takes Enter and a controller at once after a click', () => {
    const { mouse, send, controls, log, frames } = play();
    const heard = vi.fn();
    frames(2);
    mouse(true);
    frames(1);
    expect(log).toMatchObject({ held: false, ended: [true] });
    expect(controls.holdingFire()).toBe(false);
    // What the browser makes of Enter on a button, and screenKeys.ts of A, before or after the click.
    window.addEventListener('click', heard);
    send('click', { button: 0, detail: 0 });
    expect(heard).toHaveBeenCalledTimes(1);
    mouse(false);
    expect(heard).toHaveBeenCalledTimes(1);
    send('click', { button: 0, detail: 0 });
    expect(heard).toHaveBeenCalledTimes(2);
    expect(controls.takeFire()).toBe(false);
    mouse(true);
    expect(controls.takeFire()).toBe(true);
  });

  it('does not fire by a trigger until it is let go and pulled again', () => {
    const { plug, hold, controls, log, frames } = play();
    plug(true);
    frames(3);
    hold(TRIGGER, true);
    frames(1);
    expect(log.ended).toEqual([true]);
    frames(5);
    expect(controls.holdingFire()).toBe(false);
    hold(TRIGGER, false);
    frames(1);
    hold(TRIGGER, true);
    frames(1);
    expect(controls.holdingFire()).toBe(true);
  });

  it('is not the click that brings the window back', () => {
    const { mouse, send, window, log, frames, controls } = play();
    frames(2);
    send('focus', {}, window);
    mouse(true);
    frames(2);
    expect(log.held).toBe(true);
    mouse(false);
    now += 1000;
    mouse(true);
    frames(1);
    expect(log).toMatchObject({ held: false, ended: [true] });
    expect(controls.takeFire()).toBe(false);
  });

  it('is any other, though a button has just taken the focus or lost it', () => {
    const { key, send, area, log, frames, controls } = play();
    frames(2);
    send('focus', {}, area);
    key(true, 'KeyD');
    frames(1);
    expect(log).toMatchObject({ held: false, ended: [true] });
    // And it stays spent for as long as it is down.
    send('blur', {}, area);
    key(true, 'KeyD', { repeat: true });
    frames(1);
    expect(controls.move()).toEqual({ x: 0, y: 0 });
  });

  it.each(['F11', 'AudioVolumeUp', 'MediaPlayPause', 'CapsLock', 'PrintScreen', 'ShiftLeft'])(
    'is not %s, which is for something else',
    (code) => {
      const { key, log, frames } = play();
      frames(2);
      key(true, code);
      frames(1);
      expect(log.held).toBe(true);
      key(true, 'KeyF');
      frames(1);
      expect(log.held).toBe(false);
    },
  );
});

describe('a key that may end one', () => {
  const may = (code: string, fields = {}): boolean =>
    maySkip({
      code,
      key: code,
      ctrlKey: false,
      altKey: false,
      metaKey: false,
      ...fields,
    } as KeyboardEvent);

  it('is any the game could be meant by', () => {
    for (const code of ['KeyF', 'Space', 'Enter', 'Escape', 'ArrowUp', 'Digit1', 'Tab', 'Numpad5'])
      expect(may(code), code).toBe(true);
    // One whose name only begins as those of the others do.
    expect(may('KeyF', { key: 'F' })).toBe(true);
  });

  it('is not a shortcut, nor one with no code whose name says what it is for', () => {
    expect(may('KeyR', { ctrlKey: true })).toBe(false);
    expect(may('F5')).toBe(false);
    expect(may('', { key: 'AudioVolumeDown' })).toBe(false);
    for (const code of ['MediaTrackNext', 'BrowserBack', 'LaunchMail', 'NumLock', 'VolumeMute'])
      expect(may(code), code).toBe(false);
  });
});

describe('what is held when a boss comes', () => {
  it('goes on once its entrance is over: a key, the button that fires and a trigger', () => {
    const { mouse, key, plug, hold, controls, log, frames, meet } = play();
    plug(true);
    key(true, 'KeyW');
    mouse(true);
    meet();
    expect(controls.take('dash')).toBe(false);
    frames(100);
    expect(log.held).toBe(false);
    expect(controls.move()).toEqual({ x: 0, y: -1 });
    expect(controls.holdingFire()).toBe(true);
    mouse(false);
    expect(controls.holdingFire()).toBe(false);
    hold(TRIGGER, true);
    frames(1);
    expect(controls.holdingFire()).toBe(true);
  });

  it('is let go if that is done meanwhile', () => {
    const { mouse, key, controls, log, frames, meet } = play();
    key(true, 'KeyW');
    mouse(true);
    meet();
    key(false, 'KeyW');
    mouse(false);
    frames(100);
    expect(log.held).toBe(false);
    expect(controls.move()).toEqual({ x: 0, y: 0 });
    expect(controls.holdingFire()).toBe(false);
  });

  it('can change in the moment when no press ends it, and does nothing else', () => {
    const { mouse, key, controls, log, frames, meet } = play();
    meet();
    key(true, 'KeyD');
    key(true, 'Space');
    mouse(true);
    frames(deaf);
    key(true, 'KeyD', { repeat: true });
    frames(1);
    expect(log.held).toBe(true);
    frames(100);
    expect(log.ended).toEqual([false, false]);
    expect(controls.move()).toEqual({ x: 1, y: 0 });
    expect(controls.take('dash')).toBe(false);
    expect(controls.holdingFire()).toBe(true);
  });
});

describe('a controller lost in a cutscene', () => {
  it('pauses the game once it is over', () => {
    const { plug, hold, controls, log, frames } = play();
    plug(true);
    frames(1);
    hold(0, true);
    // It is what you hold, though the press only wakes it.
    controls.poll(FRAME.ms, false);
    expect(controls.device).toBe('pad');
    plug(false);
    frames(3);
    expect(log.held).toBe(true);
    frames(100);
    expect(log.held).toBe(false);
    expect(controls.take('pause')).toBe(true);
    expect(controls.take('pause')).toBe(false);
  });

  it('does not once you have pressed something else', () => {
    const { plug, hold, key, controls, frames } = play();
    plug(true);
    hold(0, true);
    controls.poll(FRAME.ms, false);
    plug(false);
    controls.rest(true);
    frames(100);
    key(true, 'KeyW');
    expect(controls.take('pause')).toBe(false);
  });
});
