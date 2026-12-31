import type { HeadPart, PatternDef } from '../data/schemas';
import { strikeRound } from './blast';
import type { MechStats } from './build';
import { flare } from './gear';
import { heatShare, looseShare } from './heat';
import type { GunSettings } from './gunSettings';
import { headAs } from './worn';
import type { World } from './world';

/** The pyrometer: the hotter your arms run, the larger your shots. */

export type HeatStep = Extract<HeadPart, { behaviour: 'pyrometer' }>['steps'][number];

/** The step the heat is at now, or null below the first and with no pyrometer. */
export function hotStep({ player }: World, stats: MechStats): HeatStep | null {
  const steps: readonly HeatStep[] = headAs(stats, 'pyrometer')?.steps ?? [];
  const share = heatShare(player.weapon.heat, stats.heat);
  // They go from the coolest to the hottest.
  return steps.filter(({ at }) => share >= at).at(-1) ?? null;
}

/** A pattern as it is at this heat. */
export const hotPattern = (pattern: PatternDef, step: HeatStep): PatternDef => ({
  ...pattern,
  bulletRadius: pattern.bulletRadius * step.size,
  pierce: pattern.pierce + step.pierce,
  ...(pattern.lob && {
    lob: {
      ...pattern.lob,
      landRadius: pattern.lob.landRadius * Math.sqrt(step.size),
      landDamage: Math.round(pattern.lob.landDamage * step.damage),
    },
  }),
});

/** An arm that strikes grows by a part of what a bullet does, or it would cross the room. */
const STRIKE_GROWTH = 0.3;

/** What the heat makes of an arm that fires no pattern: it reaches a little farther and hits harder. */
export function hotArm(
  { sweep, ball, saw, pile, charge, hook, maul, hand, sink }: GunSettings,
  { size, damage }: HeatStep,
): Partial<GunSettings> {
  const grow = 1 + (size - 1) * STRIKE_GROWTH;
  const more = <T extends { readonly radius: number; readonly damage: number }>(of: T): T => ({
    ...of,
    radius: of.radius * grow,
    damage: of.damage * damage,
  });
  return {
    ...(sweep && { sweep: more(sweep) }),
    ...(ball && {
      ball: {
        ...more(ball),
        fullDamage: ball.fullDamage * damage,
        thrownDamage: ball.thrownDamage * damage,
        ...(ball.burst && { burst: more(ball.burst) }),
      },
    }),
    ...(saw && { saw: { ...saw, reach: saw.reach * grow, damage: saw.damage * damage } }),
    ...(pile && {
      pile: { ...pile, reach: pile.reach * grow, slamDamage: pile.slamDamage * damage },
      ...(charge && { charge: { ...charge, fullDamage: charge.fullDamage * damage } }),
    }),
    ...(hook && { hook: { ...hook, damage: hook.damage * damage } }),
    ...(maul && { maul: { ...more(maul), ...(maul.again && { again: more(maul.again) }) } }),
    ...(hand && { hand: more(hand) }),
    ...(sink && { sink: { ...sink, letGo: more(sink.letGo) } }),
  };
}

/** Bloom: once the arms have cooled right down, the most heat they held goes out as a ring. Returns the hits. */
export function stepBloom(world: World, stats: MechStats): number {
  const { player } = world;
  const { gear, weapon } = player;
  const bloom = headAs(stats, 'pyrometer')?.bloom;
  const share = bloom ? looseShare(weapon.heat, stats.heat) : 0;
  gear.peak = Math.max(gear.peak, share);
  if (!bloom || share > 0) return 0;
  const { peak } = gear;
  gear.peak = 0;
  if (peak < bloom.from) return 0;
  flare(world, 'bloom', player, bloom.radius);
  const blow = { radius: bloom.radius, damage: Math.round(bloom.damage * peak), shove: 0 };
  return strikeRound(world, player, blow, stats);
}
