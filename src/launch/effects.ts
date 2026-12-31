import { RAIL_MS } from './acting';
import type { Quirk } from './draw';
import type { Cues } from './timeline';

/** Everything in a launch that makes a sound of its own. */
export const EFFECTS = [
  'hoist',
  'land',
  'lock',
  'echo',
  'wake',
  'servo',
  'vent',
  'doors',
  'ring',
  'hush',
  'shot',
  'pass',
  'ride',
  'muzzle',
  'by',
  'engines',
  'wind',
  'burn',
  'cloud',
  'rush',
  'brake',
] as const;
export type Effect = (typeof EFFECTS)[number];

export interface EffectCue {
  readonly what: Effect;
  /** When, in milliseconds from the start, and for how long, for what lasts as long as a shot. */
  readonly at: number;
  readonly ms: number;
  /** For a ring, how far along the barrel it is, from 0 to 1. */
  readonly share?: number;
}

/** Every sound of a launch, in order. */
export function effectsOf(cues: Cues, quirk: Quirk | null, dark = -1): readonly EffectCue[] {
  const { shots, beat, touch, rings, fire, muzzle, tip, burn, cloud, clear, brake, end } = cues;
  // The landing's blow, a beat after the last picture, cuts off what is left of the fall. It may come late.
  const down = end + beat * 3;
  const list: EffectCue[] = [
    { what: 'hoist', at: 0, ms: touch },
    { what: 'land', at: touch, ms: 900 },
    { what: 'lock', at: cues.lockLeft, ms: 700 },
    { what: 'lock', at: cues.lockRight, ms: 700 },
    { what: 'wake', at: cues.eyes, ms: 500 },
    { what: 'servo', at: cues.hand - 60, ms: 260 },
    { what: 'vent', at: cues.vent, ms: 700 },
    { what: 'hush', at: cues.hush, ms: fire - cues.hush },
    { what: 'shot', at: fire, ms: 2600 },
    { what: 'pass', at: fire, ms: RAIL_MS * 2.2 },
    { what: 'ride', at: shots.ride.from, ms: shots.ride.to - shots.ride.from },
    { what: 'muzzle', at: muzzle, ms: 900 },
    { what: 'by', at: muzzle + beat, ms: 700 },
    { what: 'engines', at: muzzle, ms: tip - muzzle },
    // The air it falls into: a breath of it at first; then it burns; then nothing but the cloud
    // going by; and a roar once it is out under that.
    { what: 'wind', at: tip + beat, ms: burn - tip - beat / 2 },
    { what: 'burn', at: burn, ms: cloud - burn },
    { what: 'cloud', at: cloud, ms: clear - cloud },
    { what: 'rush', at: clear, ms: down - clear },
    { what: 'brake', at: brake, ms: down - brake },
  ];
  rings.forEach((at, i) => {
    if (i === dark) return;
    const next = rings[i + 1] ?? at + beat;
    list.push({ what: 'ring', at, ms: next - at, share: i / (rings.length - 1) });
  });
  // Doors that stood open make no sound, and a second sled's clamps close a moment after yours.
  if (quirk !== 'doors-open') list.push({ what: 'doors', at: cues.doors, ms: beat * 2.2 });
  if (quirk === 'second-sled') {
    for (const at of [cues.lockLeft, cues.lockRight])
      list.push({ what: 'echo', at: at + 20, ms: 700 });
  }
  return list.sort((a, b) => a.at - b.at);
}
