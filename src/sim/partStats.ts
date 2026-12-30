import type { Tuning } from '../config/tuning';
import type { BackPart, HeadPart, PartDef } from '../data/schemas';
import type { AegisSettings } from './aegis';
import { halfArc } from './arc';
import type { LootLuck } from './loot';
import type { PulseSettings } from './pulse';
import type { StillnessSettings } from './stillness';
import type { VentSettings } from './vent';
import type { GunSettings } from './weapon';

/**
 * What each arm, head and back part gives the mech, as the settings the rest
 * of the simulation reads. Each goes by the options its data has, never by
 * its id, so a new part needs no code. mechStats in build.ts puts them
 * together.
 */

type PartOfSlot<S extends PartDef['slot']> = Extract<PartDef, { slot: S }>;

/** The rules no one part owns that these read. */
export type PartRules = Pick<Tuning, 'parts' | 'offline'>;

/**
 * An arm's gun, blade or shield. Offline, each keeps a weak form:
 * - a gun fires a single bullet of its pattern each shot, uncharged, without
 *   spinning up and with no echo;
 * - a blade does 1 damage and no longer cuts bullets;
 * - a shield covers a share of its arc, and turns nothing;
 * - none of them kicks, climbs, changes pattern or goes by your dash.
 *
 * None of them is faster or hotter to fire than the `offline` tuning allows.
 */
export function gunOf(
  arm: PartOfSlot<'arm'>,
  offline: boolean,
  { parts, offline: weak }: PartRules,
): GunSettings {
  const { patternId, barrelLength, charge, spinUpMs, auto, echoMs, sweep, shield } = arm;
  const { kick, every, ramp, onDash } = arm;
  const { edge, calledIn, crosses, spinsOnVent, echoesFromMs } = arm;
  return {
    ...(patternId !== undefined && { patternId }),
    fireRate: offline ? Math.min(arm.fireRate, weak.armFireRate) : arm.fireRate,
    heatPerShot: offline ? Math.min(arm.heatPerShot, weak.armHeat) : arm.heatPerShot,
    barrelLength,
    family: arm.family,
    charge: offline ? null : (charge ?? null),
    single: offline,
    ...(auto && { auto: { range: auto.range } }),
    ...(echoMs !== undefined && !offline && { echoMs }),
    ...(spinUpMs !== undefined &&
      !offline && {
        spin: { upMs: spinUpMs, downMs: parts.spinDownMs, startShare: parts.spinStartShare },
      }),
    ...(sweep && {
      sweep: {
        radius: sweep.radius,
        half: halfArc(sweep.arcDeg),
        damage: offline ? 1 : sweep.damage,
        ms: sweep.ms,
        cuts: !offline,
        turns: sweep.turns && !offline,
      },
    }),
    ...(shield && {
      shield: {
        radius: shield.radius,
        half: halfArc(shield.arcDeg) * (offline ? weak.shieldArcShare : 1),
        heatPerBullet: shield.heatPerBullet,
        speedShare: shield.speedShare,
        turns: shield.turns && !offline,
        ...(shield.throws && { throws: shield.throws }),
      },
    }),
    ...(!offline && {
      ...(kick !== undefined && { kick }),
      ...(every && { every }),
      ...(ramp && { ramp }),
      ...(onDash && { onDash }),
      ...(edge && { edge }),
      ...(calledIn && { calledIn }),
      ...(crosses && { crosses }),
      ...(spinsOnVent && { spinsOnVent }),
      ...(echoesFromMs !== undefined && { echoesFromMs }),
    }),
  };
}

/** What a head gives. Without one, or offline, it gives nothing. */
export interface HeadStats {
  /** The head itself, for what only one of them does: see worn.ts. */
  readonly headPart: HeadPart | null;
  /** The scanner, or null without one. */
  readonly scanner: { readonly warnMs: number } | null;
  /** How far a tracker lets each of your bullets turn toward enemies, in degrees a second: 0 without one. */
  readonly homing: number;
  /** What a prospector does for loot, or null without one. */
  readonly luck: LootLuck | null;
  /** The heat each kill takes off, with a coolant head: 0 without one. */
  readonly heatPerKill: number;
  /** For the drawing: phantoms are shown plainly, and where each bullet goes in this long. Null without a head that does so. */
  readonly sight: { readonly pathMs: number } | null;
}

const NO_HEAD: HeadStats = {
  ...{ scanner: null, homing: 0, luck: null },
  ...{ heatPerKill: 0, sight: null, headPart: null },
};

/** What the part in the head slot gives as a head. An arm or a back part there is no head. */
export function headStats(head: PartDef | null): HeadStats {
  if (head?.slot !== 'head') return NO_HEAD;
  return { ...oldHead(head), headPart: head };
}

function oldHead(head: HeadPart): HeadStats {
  switch (head.behaviour) {
    case 'scanner':
      return { ...NO_HEAD, scanner: { warnMs: head.warnMs } };
    case 'tracker':
      return { ...NO_HEAD, homing: head.homing };
    case 'prospector':
      return { ...NO_HEAD, luck: { dropScale: head.dropScale, tierScale: head.tierScale } };
    case 'coolant':
      return { ...NO_HEAD, heatPerKill: head.heatPerKill };
    case 'sight':
      return { ...NO_HEAD, sight: { pathMs: head.pathMs } };
    default:
      // Those of Phase 12 say what they do for themselves.
      return NO_HEAD;
  }
}

/** What a back part gives. Without one, or offline, it gives nothing. */
export interface BackStats {
  /** The part itself, for what only one of them does: see worn.ts. */
  readonly part: BackPart | null;
  /** Q's pulse, or null without one. */
  readonly pulse: PulseSettings | null;
  /** Q's vent, or null without one. */
  readonly vent: VentSettings | null;
  /** Q's aegis, or null without one. */
  readonly aegis: AegisSettings | null;
  /** Q's stillness, or null without one. */
  readonly stillness: StillnessSettings | null;
}

const NO_BACK: BackStats = { part: null, pulse: null, vent: null, aegis: null, stillness: null };

export function backStats(back: PartDef | null): BackStats {
  if (back?.slot !== 'back') return NO_BACK;
  return { ...oldBack(back), part: back };
}

function oldBack(back: BackPart): BackStats {
  switch (back.behaviour) {
    default:
      // Jets work on the dash: see dashCharges. Those of Phase 12 say what they do for themselves.
      return NO_BACK;
    case 'pulse':
      return {
        ...NO_BACK,
        pulse: {
          radius: back.radius,
          cooldownMs: back.cooldownMs,
          turns: back.turns,
          staysMs: back.staysMs,
        },
      };
    case 'vent': {
      const { radius, fullDamage, cooldownMs, blades, drags } = back;
      return { ...NO_BACK, vent: { radius, fullDamage, cooldownMs, blades, drags } };
    }
    case 'aegis': {
      const { upMs, graceMs, cooldownMs, riposte, dome, reprisal } = back;
      return {
        ...NO_BACK,
        aegis: { upMs, graceMs, cooldownMs, riposte, dome, reprisal },
      };
    }
    case 'stillness': {
      const { slowShare, slowMs, easeMs, cooldownMs } = back;
      return { ...NO_BACK, stillness: { slowShare, slowMs, easeMs, cooldownMs } };
    }
  }
}

/** The dashes a back part adds to the legs' own. */
export const dashCharges = (back: PartDef | null): number =>
  back?.slot === 'back' && back.behaviour === 'jets' ? back.dashCharges : 0;
