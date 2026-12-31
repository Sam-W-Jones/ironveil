import type { Content } from '../data/content';
import type { MeleeDefs } from '../data/meleeSchemas';
import type { PartDef, PatternDef } from '../data/schemas';
import { singleShot } from '../sim/patterns';
import type { GunSettings } from '../sim/weapon';
import { meleeDps } from './meleeDamage';

/** The damage a second that the bay counts for an arm, and for a gun of the mech's. */

/** What gunDps reads of a gun. */
type Weapon = Pick<
  GunSettings,
  | 'patternId'
  | 'fireRate'
  | 'charge'
  | 'single'
  | 'sweep'
  | 'echoMs'
  | 'every'
  | 'ramp'
  | 'hand'
  | 'sink'
> &
  MeleeDefs;

/**
 * The damage an arm does a second held down, if everything hits: bullets a
 * shot, times the shots a second, times each bullet's damage. A charged arm
 * counts its full charge, one that spins up or climbs its full speed, one with
 * an echo both volleys, and one that fires something else now and then its
 * share of that. A blade counts one enemy, and a shield does none. An offline
 * arm (`single`) fires one bullet of its pattern.
 */
export function gunDps(gun: Weapon, content: Content): number {
  const rate = gun.fireRate * (gun.ramp?.rate ?? 1);
  const blow = gun.sweep ?? gun.hand ?? gun.sink?.letGo;
  if (blow) return rate * blow.damage;
  const struck = meleeDps(gun);
  if (struck !== null) return struck;
  // A full charge that fires a pattern of its own is counted by that.
  const own = shotDamage(gun, gun.charge?.full ?? gun.patternId, content);
  if (!gun.every) return rate * own;
  const { shots, patternId } = gun.every;
  return rate * (own + (shotDamage(gun, patternId, content) - own) / shots);
}

/** What one shot does with this pattern, if all of it hits. */
function shotDamage(gun: Weapon, patternId: string | undefined, content: Content): number {
  const pattern = content.patterns.get(patternId ?? '');
  if (!pattern) return 0;
  const shot = gun.single ? singleShot(pattern) : pattern;
  const bullets = shot.bulletsPerVolley * shot.volleys * (gun.echoMs === undefined ? 1 : 2);
  return bullets * bulletDamage(shot, gun.charge?.fullDamage, content);
}

/** What one bullet or shell of a pattern does to what it hits, with the burst that follows if a hit sets it off. */
function bulletDamage(pattern: PatternDef, charged: number | undefined, content: Content): number {
  const { lob, burst, burstOnHit } = pattern;
  const own = lob ? lob.landDamage : (charged ?? pattern.damage);
  const next = lob || burstOnHit ? content.patterns.get(burst ?? '') : undefined;
  if (!next) return own;
  return own + next.bulletsPerVolley * bulletDamage(next, undefined, content);
}

/** The damage a second of an arm from parts.json, working. */
export function armDps(arm: Extract<PartDef, { slot: 'arm' }>, content: Content): number {
  const { sweep, hand, sink, fireRate, patternId, echoMs, every, ramp, charge = null } = arm;
  const struck = meleeDps(arm);
  if (struck !== null) return struck;
  const blow = sweep ?? hand ?? sink?.letGo;
  if (blow) return fireRate * (ramp?.rate ?? 1) * blow.damage;
  const gun = { patternId, fireRate, charge, echoMs, every, ramp, single: false };
  const { paint, auto } = arm;
  if (paint) {
    // A round of marking, which takes as long as its marks do, and then one shot at each.
    const missile = shotDamage(gun, patternId, content);
    return (paint.max * missile) / ((paint.max * paint.markMs) / 1000 + 1 / fireRate);
  }
  return gunDps(gun, content) * (auto?.count ?? 1);
}
