import type { Content } from '../data/content';
import type { MechStats } from './build';
import { dashShare } from './dash';
import { chargedArm } from './edge';
import { markedOne } from './gear';
import { isOverheated } from './heat';
import { strikesWithin } from './meleeStats';
import { hotArm, hotStep } from './pyrometer';
import { isLifted } from './lift';
import { isClear } from './sight';
import { GEAR_SLOTS, type GearSlot, type PerSlot } from './slots';
import { stepsIn } from './time';
import { isHeldUp, rateNow, type GunNow, type GunSettings } from './weapon';
import { backAs, firstBack, headAs, servedBy, serves } from './worn';
import type { World } from './world';

/**
 * What the head and the back part make of your arms in this step (Phase 12). A
 * part's own numbers come from build.ts. What is worked out here also goes by
 * what the mech is doing: whether a rack has rounds left, whether a dash is on,
 * how hot the arms are. It only reads, so the drawing can ask as well.
 */

/** The guns as they are being changed, and whether any has been. */
class Hands {
  readonly guns: Record<GearSlot, GunSettings | null>;
  changed = false;

  constructor(guns: PerSlot<GunSettings | null>) {
    this.guns = { ...guns };
  }

  set(slot: GearSlot, fields: Partial<GunSettings>, now: GunNow = {}): void {
    const gun = this.guns[slot];
    if (!gun) return;
    this.guns[slot] = { ...gun, ...fields, now: { ...gun.now, ...now } };
    this.changed = true;
  }

  /** The slots with an arm that fires a pattern, by a test of it. */
  firing(test: (gun: GunSettings) => boolean = () => true): GearSlot[] {
    return GEAR_SLOTS.filter((slot) => {
      const gun = this.guns[slot];
      return gun !== null && gun.patternId !== undefined && !gun.single && test(gun);
    });
  }
}

/** The mech's numbers with its arms as they are in this step. The same object when nothing touches them. */
export function armed(world: World, stats: MechStats): MechStats {
  const { gear } = world.player;
  const hands = new Hands(stats.guns);
  copyDrones(world, stats, hands);
  aimThemselves(world, stats, hands);
  feedMissiles(world, stats, hands);
  fillBanks(world, stats, hands);
  crossFeed(world, stats, hands);
  strafe(world, stats, hands);
  const hot = hotStep(world, stats);
  for (const slot of GEAR_SLOTS) {
    const gun = hands.guns[slot];
    if (!gun) continue;
    if (hot && serves(headAs(stats, 'pyrometer') ?? {}, gun)) hands.set(slot, hotArm(gun, hot));
    // The blade waits for the charge: see edge.ts.
    if (gun.edge && chargedArm(hands.guns)) hands.set(slot, {}, { rests: true });
    if (gear.cold > 0) hands.set(slot, { heatPerShot: 0 });
    if (gun.greets && gear.greet) {
      // See greet.ts.
      const now = { onto: gear.greet.id, orAt: gear.greet, fires: true, runsOn: true };
      hands.set(slot, { heatPerShot: 0 }, now);
    }
    if (gear.disc === slot || isLifted(world.player)) hands.set(slot, {}, { rests: true });
  }
  return hands.changed ? { ...stats, guns: hands.guns } : stats;
}

/** A cradle's own drone, and every drone with the rounds of your other arm. */
function copyDrones({ player }: World, stats: MechStats, hands: Hands): void {
  const cradle = firstBack(stats, 'cradle');
  if (!cradle) return;
  const { slot: home, part } = cradle;
  const { patternId, fireRate, heatPerShot, range } = part.drone;
  hands.guns[home] = {
    ...{ patternId, fireRate, heatPerShot, barrelLength: 8, charge: null, single: false },
    ...{ family: 'drone', auto: { range, count: 1 } },
  };
  hands.changed = true;
  const from = hands.firing(({ family }) => family !== 'drone').at(0);
  const other = from && hands.guns[from];
  const rests = player.backs[home].gear.away !== null;
  for (const slot of hands.firing(({ family }) => family === 'drone')) {
    if (!other) {
      if (rests) hands.set(slot, {}, { rests });
      continue;
    }
    const { charge } = other;
    const damage = charge
      ? Math.max(1, Math.round(charge.fullDamage * part.share))
      : other.now?.damage;
    const rate = charge ? 1000 / charge.fullMs : other.fireRate;
    const copy = { patternId: other.patternId, fireRate: rate * part.share };
    hands.set(slot, copy, { ...(damage !== undefined && { damage }), rests });
  }
}

/** Arms that a head aims: melee arms that strike by themselves, and beams that find their own target. */
function aimThemselves(world: World, stats: MechStats, hands: Hands): void {
  const { player, enemies, arena, content } = world;
  const near = headAs(stats, 'near');
  if (near) {
    const { follow } = player.gear;
    const struck = markedOne(enemies, follow?.id);
    const sees = struck !== null && isClear(player, struck, 0, arena);
    for (const slot of GEAR_SLOTS) {
      const gun = hands.guns[slot];
      const range = serves(near, gun) ? strikesWithin(gun, near.seesPx) : null;
      if (range !== null) hands.set(slot, { auto: { range, count: 1 } });
      else if (sees && follow && gun?.patternId !== undefined && !gun.auto) {
        hands.set(slot, {}, { onto: follow.id, fires: true });
      }
    }
  }
  const laser = headAs(stats, 'laser');
  if (!laser) return;
  for (const slot of servedBy(laser, hands)) {
    const gun = hands.guns[slot]!;
    if (gun.patternId === undefined || gun.auto) continue;
    const banked = firstBack(stats, 'bank') !== null;
    const range = banked ? laser.range : Math.min(laser.range, reachOf(gun, content));
    hands.set(slot, {}, { seeks: { range } });
  }
}

/** How far a gun's bullets go, from its mount. */
export const reachOf = (gun: GunSettings, content: Pick<Content, 'patterns'>): number =>
  gun.barrelLength + (content.patterns.get(gun.patternId ?? '')?.range ?? Infinity);

/** Missile arms fire faster, and cooler, while a rack has rounds for them. */
function feedMissiles({ player }: World, stats: MechStats, hands: Hands): void {
  const rack = firstBack(stats, 'rack');
  if (!rack) return;
  const { slot: from, part } = rack;
  const { rounds, salvo } = player.backs[from].gear;
  if ((rounds ?? part.rounds) < 1 || salvo > 0) return;
  for (const slot of servedBy(part, hands)) {
    const { fireRate, heatPerShot, paint } = hands.guns[slot]!;
    const faster = { fireRate: fireRate * part.rate, heatPerShot: heatPerShot * part.heatShare };
    // One that paints fires all it has marked at once, so it is the marking that goes faster.
    const marks = paint && { paint: { ...paint, markMs: paint.markMs / part.rate } };
    hands.set(slot, { ...faster, ...marks }, { fed: from });
  }
}

/** Beam arms put their shots in a bank. A charged one no longer charges: the bank does it for it. */
function fillBanks({ player }: World, stats: MechStats, hands: Hands): void {
  const bank = firstBack(stats, 'bank');
  if (!bank) return;
  const { slot: into, part } = bank;
  const full = player.backs[into].gear.filling >= stepsIn(part.fullMs);
  for (const slot of servedBy(part, hands)) {
    const { charge, fireRate, heatPerShot } = hands.guns[slot]!;
    const steady = charge
      ? { charge: null, fireRate: Math.min(fireRate, 1000 / charge.fullMs) }
      : {};
    const damage = charge ? { damage: charge.fullDamage } : {};
    const cooler = { heatPerShot: heatPerShot * part.heatShare };
    hands.set(slot, { ...steady, ...cooler }, { ...damage, banks: into, rests: full });
  }
}

/** Two guns that fire each other's rounds, or one that fires behind it too. */
function crossFeed({ player }: World, stats: MechStats, hands: Hands): void {
  const feed = firstBack(stats, 'feed')?.part;
  if (!feed) return;
  const guns = servedBy(feed, hands);
  if (guns.length === 1) hands.set(guns[0], {}, { rear: true });
  if (guns.length < 2) return;
  const [one, two] = guns;
  const heatOf = (slot: GearSlot): number =>
    hands.guns[slot]!.heatPerShot * hands.guns[slot]!.fireRate;
  const locked = feed.handOver && isOverheated(player.weapon.heat);
  // The hotter of the two is the one that locks.
  const free = heatOf(one) < heatOf(two) ? one : two;
  if (feed.sync) {
    // Each still spins up and climbs as it does alone, and both go by the mean of the two.
    const rateOf = (slot: GearSlot): number => rateNow(hands.guns[slot]!, player.weapon.guns[slot]);
    const beat = (rateOf(one) + rateOf(two)) / 2;
    for (const slot of [one, two]) hands.set(slot, {}, { beat });
  }
  for (const slot of [one, two]) {
    const other = slot === one ? two : one;
    const whole = locked && slot === free;
    const cold = whole ? { heatPerShot: 0 } : {};
    hands.set(slot, cold, { feeds: { slot: other, whole }, ...(whole && { runsOn: true }) });
  }
}

/** Arms that fire by themselves through a dash. */
function strafe({ player }: World, stats: MechStats, hands: Hands): void {
  if (player.dash.age !== 0 && dashShare(player.dash, stats.dash) === 0) return;
  for (const back of GEAR_SLOTS) {
    const rate = backAs(stats, back, 'jets')?.strafe;
    if (rate === undefined) continue;
    for (const slot of GEAR_SLOTS) {
      const gun = hands.guns[slot];
      if (!gun || gun.auto) continue;
      const faster = { fireRate: gun.fireRate * rate };
      // A saw and a weight go faster while you hold them at it.
      if (gun.saw || gun.ball) hands.set(slot, faster);
      // What is held up is not fired, and a hook would carry you out of the dash.
      if (isHeldUp(gun)) continue;
      const charge = gun.charge && { ...gun.charge, minMs: 0, fullMs: FAST_CHARGE_MS };
      const beat = gun.now?.beat && { beat: gun.now.beat * rate };
      hands.set(slot, { ...faster, charge }, { fires: true, ...beat });
    }
  }
}

/** A charged arm fills this fast in a strafing dash, so that it fires in one at all. */
const FAST_CHARGE_MS = 50;
