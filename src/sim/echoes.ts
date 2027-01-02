import type { PatternDef } from '../data/schemas';
import { setMaker } from './makers';
import { fireVolley, type Muzzle } from './patterns';
import type { Sky } from './shells';
import { stepsIn } from './time';
import type { ArmSlot } from './weapon';
import type { World } from './world';

/**
 * Echoes (plan, Phase 5: the echo carbine): each volley of an arm with an
 * `echoMs` is fired again that long after, from where it was fired and the
 * same way, wherever the mech is by then. An echo adds no heat and has no
 * echo of its own. It comes even if its arm has been lost meanwhile.
 */
export interface Echo {
  readonly slot: ArmSlot;
  /** Where the volley was fired from, and which way. */
  readonly muzzle: Muzzle;
  readonly pattern: PatternDef;
  /** Which of the pattern's volleys it was. */
  readonly volley: number;
  readonly damage: number;
  /** Steps since the volley: 0 in the step it was fired. */
  age: number;
  /** The age it is fired again at. It is gone from the list in that same step. */
  readonly steps: number;
}

/** Notes a volley just fired, to be fired again `echoMs` later. */
export function addEcho(
  echoes: Echo[],
  volley: Omit<Echo, 'age' | 'steps' | 'muzzle'>,
  { x, y, facing, reach, target, hard, traits }: Muzzle,
  echoMs: number,
): void {
  // A copy, as an enemy aimed at moves on.
  const to = target && { x: target.x, y: target.y };
  const muzzle = { x, y, facing, reach, target: to, hard, traits };
  echoes.push({ ...volley, muzzle, age: 0, steps: Math.max(1, Math.round(stepsIn(echoMs))) });
}

/** Ages every echo by one step, and fires those that are due. */
export function stepEchoes(world: World): void {
  const { echoes, playerBullets, arena, rng, shells, field, tally } = world;
  const deck = { beams: field.beams, who: 0, mech: null };
  let kept = 0;
  for (const echo of echoes) {
    echo.age += 1;
    if (echo.age < echo.steps) {
      echoes[kept] = echo;
      kept += 1;
      continue;
    }
    const { pattern, volley, damage, muzzle } = echo;
    const sky: Sky = { shells, side: 'player', maker: echo.slot, deck };
    setMaker(playerBullets, echo.slot);
    fireVolley(pattern, volley, damage, muzzle, playerBullets, arena, rng, sky);
    setMaker(playerBullets, null);
    tally.echoes += 1;
  }
  echoes.length = kept;
}
