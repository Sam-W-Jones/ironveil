/**
 * An audio context that makes no sound but keeps count: which nodes were made, what feeds what,
 * and from when to when each source plays. It refuses what a browser refuses, so that a note
 * nobody has played yet does not throw in the middle of a launch.
 */

/** A node that was made, with what it feeds. A gain that moves a parameter feeds the parameter's node. */
export interface Made {
  readonly kind: string;
  readonly feeds: Set<Made>;
  /** For a source: when it starts and stops, in seconds. */
  from?: number;
  to?: number;
}

const finite = (...values: number[]): void => {
  for (const value of values)
    if (!Number.isFinite(value)) throw new Error(`not a number: ${value}`);
};

class Param {
  value: number;
  /** What it was told, to be looked at: how, the value and the moment. */
  readonly told: (readonly [how: string, value: number, at: number])[] = [];
  constructor(
    readonly node: Made,
    value = 0,
  ) {
    this.value = value;
  }
  private say(how: string, value: number, at: number): this {
    finite(value, at);
    if (at < 0) throw new Error(`${how} before the clock began: ${at}`);
    this.told.push([how, value, at]);
    return this;
  }
  setValueAtTime = (value: number, at: number): this => this.say('set', value, at);
  linearRampToValueAtTime = (value: number, at: number): this => this.say('line', value, at);
  exponentialRampToValueAtTime(value: number, at: number): this {
    if (!(value > 0)) throw new Error(`an exponential ramp cannot reach ${value}`);
    return this.say('ramp', value, at);
  }
  setTargetAtTime(value: number, at: number, tau: number): this {
    finite(tau);
    if (tau < 0) throw new Error('a negative time constant');
    return this.say('target', value, at);
  }
  setValueCurveAtTime(values: ArrayLike<number>, at: number, long: number): this {
    finite(...Array.from(values), long);
    if (values.length < 2 || !(long > 0)) throw new Error('a curve needs two points and a length');
    return this.say('curve', values[values.length - 1]!, at);
  }
  cancelScheduledValues = (): this => this;
  cancelAndHoldAtTime = (): this => this;
}

export class FakeContext {
  readonly sampleRate = 8000;
  readonly destination = { made: { kind: 'destination', feeds: new Set<Made>() } };
  currentTime = 0;
  readonly nodes: Made[] = [];

  private node(kind: string, params: Record<string, number> = {}): Record<string, unknown> {
    const made: Made = { kind, feeds: new Set() };
    this.nodes.push(made);
    const node: Record<string, unknown> = { made };
    node.connect = (to: { made?: Made; node?: Made }): unknown => {
      const target = to.made ?? to.node;
      if (!target) throw new Error('connected to nothing');
      made.feeds.add(target);
      return to;
    };
    node.disconnect = (): void => undefined;
    for (const [name, value] of Object.entries(params)) node[name] = new Param(made, value);
    return node;
  }

  private source(kind: string, params: Record<string, number>): Record<string, unknown> {
    const node = this.node(kind, params);
    const made = node.made as Made;
    node.start = (at = 0, offset = 0): void => {
      finite(at, offset);
      if (made.from !== undefined) throw new Error('started twice');
      if (at < 0 || offset < 0) throw new Error(`cannot start at ${at}, ${offset}`);
      made.from = at;
    };
    node.stop = (at = 0): void => {
      finite(at);
      if (made.from === undefined) throw new Error('stopped before it was started');
      made.to = at;
    };
    return node;
  }

  createGain = () => this.node('gain', { gain: 1 });
  createBiquadFilter = () => this.node('filter', { frequency: 350, Q: 1, gain: 0, detune: 0 });
  createWaveShaper = () => this.node('shaper');
  createConvolver = () => this.node('convolver');
  createDelay = () => this.node('delay', { delayTime: 0 });
  createChannelMerger = () => this.node('merger');
  createStereoPanner = () => this.node('panner', { pan: 0 });
  createDynamicsCompressor = () => this.node('compressor', { threshold: 0, ratio: 1 });
  createConstantSource = () => this.source('constant', { offset: 1 });
  createOscillator = () => ({
    ...this.source('oscillator', { frequency: 440, detune: 0 }),
    setPeriodicWave: () => undefined,
  });
  createBufferSource = () => this.source('buffer', { playbackRate: 1, detune: 0 });
  createPeriodicWave = () => ({});
  createBuffer(sides: number, length: number, sampleRate: number) {
    const data = Array.from({ length: sides }, () => new Float32Array(length));
    return {
      ...{ length, sampleRate, numberOfChannels: sides, duration: length / sampleRate },
      getChannelData: (side: number) => data[side]!,
    };
  }
}
