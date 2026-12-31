import type { Tuning } from '../config/tuning';
import type { SceneSound } from '../data/sceneSchemas';

/** The numbers of each sound a cutscene may ask for, in src/config/sceneTuning.ts, and its waveform. */
export const SCENE_SOUND_LOOKS = {
  fall: { group: 'sceneFall', wave: 'sine' },
  jets: { group: 'sceneJets', wave: 'sawtooth' },
  thud: { group: 'sceneThud', wave: 'triangle' },
  crunch: { group: 'sceneCrunch', wave: 'sawtooth' },
  scrape: { group: 'sceneScrape', wave: 'sawtooth' },
  clang: { group: 'sceneClang', wave: 'square' },
  grind: { group: 'sceneGrind', wave: 'sawtooth' },
  bolts: { group: 'sceneBolts', wave: 'square' },
  rubble: { group: 'sceneRubble', wave: 'triangle' },
  servo: { group: 'sceneServo', wave: 'sawtooth' },
  hum: { group: 'sceneHum', wave: 'sawtooth' },
  settle: { group: 'sceneSettle', wave: 'triangle' },
  gate: { group: 'sceneGate', wave: 'sawtooth' },
  engine: { group: 'sceneEngine', wave: 'square' },
  wires: { group: 'sceneWires', wave: 'triangle' },
  turning: { group: 'sceneTurning', wave: 'square' },
  waking: { group: 'sceneWaking', wave: 'sawtooth' },
  blades: { group: 'sceneBlades', wave: 'sawtooth' },
} as const satisfies Record<SceneSound, { group: keyof Tuning; wave: OscillatorType }>;
