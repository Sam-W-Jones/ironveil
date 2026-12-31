import { vi } from 'vitest';

/** A page just real enough for what listens to keys, buttons and controllers: no browser, and no picture. */

type Listener = (event: object) => void;
interface Options {
  readonly capture?: boolean;
}

/** Something that can be listened to, and pressed on. */
export class FakeNode {
  private readonly listeners: { type: string; run: Listener; capture: boolean }[] = [];

  constructor(private readonly inside: readonly FakeNode[] = []) {}

  addEventListener(type: string, run: Listener, { capture = false }: Options = {}): void {
    this.listeners.push({ type, run, capture });
  }

  contains(other: unknown): boolean {
    return other === this || this.inside.some((each) => each === other);
  }

  /** Those that hear this now, on the way in or on the way out. */
  hear(type: string, capture: boolean): Listener[] {
    return this.listeners
      .filter((it) => it.type === type && it.capture === capture)
      .map((it) => it.run);
  }
}

class FakeMouseEvent {}

/** Makes the page, with the canvas the game is played on inside the whole of it. Undo it with vi.unstubAllGlobals. */
export function fakePage() {
  const [window, area] = [new FakeNode(), new FakeNode()];
  const screen = new FakeNode([area]);
  const none = class {};
  for (const name of ['Input', 'TextArea', 'Select', 'Button', '']) {
    vi.stubGlobal(`HTML${name}Element`, none);
  }
  vi.stubGlobal('Node', FakeNode);
  vi.stubGlobal('MouseEvent', FakeMouseEvent);
  vi.stubGlobal('window', window);

  /** Sends an event to `target`, by way of the window, and gives back whether the page kept the browser from it. */
  const send = (type: string, fields: object = {}, target: FakeNode = area): boolean => {
    let [stopped, prevented] = [false, false];
    const event = Object.assign(new FakeMouseEvent(), {
      ...{ type, target, cancelable: true, isTrusted: true, detail: 0, buttons: 0 },
      ...{ pageX: 0, pageY: 0 },
      ...{ code: '', key: '', repeat: false, ctrlKey: false, altKey: false, metaKey: false },
      ...fields,
      stopImmediatePropagation: () => (stopped = true),
      preventDefault: () => (prevented = true),
    });
    Object.defineProperty(event, 'defaultPrevented', { get: () => prevented });
    for (const run of [
      ...window.hear(type, true),
      ...(target === window ? [] : target.hear(type, false)),
      // These two do not bubble.
      ...(target !== window && ['focus', 'blur'].includes(type) ? [] : window.hear(type, false)),
    ]) {
      if (!stopped) run(event);
    }
    return prevented;
  };
  /** Puts a button of the mouse down as a browser does, or lets it go. */
  const mouse = (down: boolean, button = 0): void => {
    const buttons = down ? 1 << button : 0;
    const names = down ? ['pointerdown', 'mousedown'] : ['pointerup', 'mouseup', 'click'];
    for (const name of names) send(name, { button, buttons, detail: 1 });
  };
  const key = (down: boolean, code: string, fields: object = {}): boolean =>
    send(down ? 'keydown' : 'keyup', { code, key: code, ...fields });
  return { window, area, screen, send, mouse, key };
}

/** A controller that is not there, with everything on it let go. */
export function fakePad() {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  const pad = { axes: [0, 0, 0, 0], buttons, mapping: 'standard', connected: true, index: 0 };
  const hold = (button: number, on: boolean): void => {
    buttons[button] = { pressed: on, value: Number(on) };
  };
  return { pad, hold };
}
