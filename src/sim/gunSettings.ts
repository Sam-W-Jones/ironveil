import type { Family } from '../data/families';
import type { MeleeDefs } from '../data/meleeSchemas';
import type { Point } from '../data/schemas';
import type { EveryNth } from './everyNth';
import type { GrindSettings } from './grind';
import type { HandSettings } from './hands';
import type { OnDash } from './onDash';
import type { OrbitSettings } from './orbits';
import type { PaintSettings } from './paint';
import type { RampSettings } from './ramp';
import type { ShieldSettings } from './shield';
import type { SinkSettings } from './sinks';
import type { GearSlot } from './slots';
import type { SweepSettings } from './sweep';

/** How a charged arm charges: see ArmPartSchema in armSchemas.ts. */
export interface ChargeSettings {
  readonly fullMs: number;
  readonly minMs: number;
  readonly fullDamage: number;
  /** The pattern a full charge fires instead of the arm's own. */
  readonly full?: string;
  /** Held this much longer once it is full, it goes off by itself. Left out, it waits for ever. */
  readonly holdMs?: number;
}

/** How a gun that spins up does it: its fire rate climbs from a share of the full one. */
export interface SpinSettings {
  /** How long the trigger must be held for the full rate. */
  readonly upMs: number;
  /** How long it takes to come to rest again. */
  readonly downMs: number;
  /** The share of its fire rate it has at rest. */
  readonly startShare: number;
}

/** An arm's gun, or its blade, shield or other melee use, from its part (see gunOf in partStats.ts). */
export interface GunSettings extends MeleeDefs {
  /** The pattern each shot fires, from patterns.json. Left out for a blade and a shield. */
  readonly patternId?: string;
  /** Shots, or sweeps, a second while the trigger is held: a charged arm's most. */
  readonly fireRate: number;
  /** Heat each shot or sweep adds: a charged arm's at full charge. */
  readonly heatPerShot: number;
  /** How far out from the arm's mount its shots start. */
  readonly barrelLength: number;
  /** Null for an arm that fires while the trigger is held. */
  readonly charge: ChargeSettings | null;
  /** Whether each shot is a single bullet of the pattern, as an offline arm's are. */
  readonly single: boolean;
  /** Left out for an arm that has its full fire rate at once. */
  readonly spin?: SpinSettings;
  /** For an arm that aims and fires by itself: how far it can see. */
  readonly auto?: {
    readonly range: number;
    /** How many drones: each shoots a different enemy if there is one. */
    readonly count: number;
    /** For a drone sent out to where you aim: how far from you it may go. See drones.ts. */
    readonly sent?: { readonly leash: number };
  };
  /** For an arm whose volleys are fired again: how long after. See echoes.ts. */
  readonly echoMs?: number;
  /** For a blade: what each sweep does. */
  readonly sweep?: SweepSettings;
  /** For a shield: what it stops. */
  readonly shield?: ShieldSettings;
  /** How far each shot or sweep throws the mech back, in pixels: see kick.ts. */
  readonly kick?: number;
  /** For an arm that fires another pattern every so many shots: see everyNth.ts. */
  readonly every?: EveryNth;
  /** For an arm that fires faster as it goes on: see ramp.ts. */
  readonly ramp?: RampSettings;
  /** For an arm that does something as you dash: see onDash.ts. */
  readonly onDash?: OnDash;
  /** For an arm that leaves you untouchable for this long after each shot or sweep: see untouched.ts. */
  readonly untouchedMs?: number;
  /** For a gun whose barrels cut bullets at full spin: see grind.ts. */
  readonly grind?: GrindSettings;
  /** For a gun that marks what you aim at, and fires at every mark when you let go: see paint.ts. */
  readonly paint?: PaintSettings;
  /** For a melee arm that works, whose hits stagger: how many plain hits each is worth to the guard. See meleeHit.ts. */
  readonly guards?: number;
  /** For a gun whose shots circle you, an arm that throws a point that draws things in, and one that is a hand of its own: see orbits.ts, sinks.ts and hands.ts. */
  readonly orbit?: OrbitSettings;
  readonly sink?: SinkSettings;
  readonly hand?: HandSettings;
  /** Whether each volley is fired behind the mech too, from the same place: see bothWays in mounts.ts. */
  readonly behind?: boolean;
  /** The kind of arm it is, for what works with a kind. */
  readonly family?: Family;
  /** What a coupling has set on it: see pairSchemas.ts. */
  readonly edge?: { readonly patternId: string; readonly reach: number };
  readonly calledIn?: boolean;
  readonly crosses?: { readonly times: number; readonly radius: number };
  readonly spinsOnVent?: boolean;
  readonly echoesFromMs?: number;
  readonly greets?: boolean;
  readonly gathers?: { readonly spreadDeg: number };
  /** What your head and back make of it in this step: see armed.ts. */
  readonly now?: GunNow;
}

/** What only holds for a step, by what the rest of the mech is doing. */
export interface GunNow {
  /** It aims itself at an enemy it can see within `range`, and fires by the trigger as ever. */
  readonly seeks?: { readonly range: number };
  /** An arm that aims itself goes for this enemy first, by its id as marks keep it. */
  readonly onto?: number;
  /** Where it points once that one is gone. */
  readonly orAt?: Point;
  /** It fires, trigger or none. */
  readonly fires?: boolean;
  /** It does not fire, whatever the trigger says. */
  readonly rests?: boolean;
  /** The shots a second it fires, to keep time with another, however far up its own rate has climbed. */
  readonly beat?: number;
  /** An overheat does not lock it. */
  readonly runsOn?: boolean;
  /** Its bullets' damage, in place of its pattern's own. */
  readonly damage?: number;
  /** Its shots go into the bank in this slot. */
  readonly banks?: GearSlot;
  /** Its missiles come from the rack in this slot. */
  readonly fed?: GearSlot;
  /** With each shot it fires a round of the gun in this slot too, or all of that gun's shot. */
  readonly feeds?: { readonly slot: GearSlot; readonly whole: boolean };
  /** With each shot it fires one round straight behind you, from the drum on your back. */
  readonly rear?: boolean;
}
