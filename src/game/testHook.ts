import type { Grade, Point, PrizeId, Rect, RoomKind } from '../data/schemas';
import { abilitiesOf, type AbilityState } from '../sim/abilities';
import { isDown, offlineSlots, pipsLeft } from '../sim/armour';
import { bulletPace } from '../sim/backs';
import type { BulletStore } from '../sim/bullets';
import type { Build, MechStats, SlotName } from '../sim/build';
import { dashCharge, dashShare } from '../sim/dash';
import { doorZones, type DoorZone } from '../sim/doors';
import { healthOf, isActive } from '../sim/enemies';
import { isOverheated, lockLeft } from '../sim/heat';
import { actionFor, type Action } from '../sim/interact';
import { pulseCharge } from '../sim/pulse';
import { bossOf, currentRoom, waveOf, type RoomPhase, type RunStats } from '../sim/runState';
import type { Salvage } from '../sim/salvage';
import { forecast } from '../sim/scanner';
import type { PerSlot } from '../sim/slots';
import { readyShares } from '../sim/weapon';
import { isPlayerInvulnerable, statsOf, type World } from '../sim/world';
import type { Asked } from '../sim/works';
import type { LaunchReport } from '../launch/launch';
import type { CodexReport } from '../codex/codex';
import type { CutsceneReport } from './cutscenes';
import type { FrameLog } from './frameStats';
import type { SoundState } from './gameAudio';
import type { PictureReport } from './pictures';

/** One bullet, as the test hook reports it. */
export interface BulletState {
  readonly x: number;
  readonly y: number;
  /** Where the last step started. */
  readonly prevX: number;
  readonly prevY: number;
  readonly radius: number;
  /** Whether it is a phantom: it looks like a bullet and does nothing. */
  readonly phantom: boolean;
}

/** Where a run is, as the test hook reports it. */
export interface RunState {
  readonly seed: number;
  /** The threat level it is played at, from 0. */
  readonly level: number;
  /** From 0. */
  readonly sector: number;
  readonly roomId: number;
  readonly kind: RoomKind;
  /** What winning the room's fight pays, or null in a room that is no plain fight. */
  readonly prize: PrizeId | null;
  /** How hard its fight is for the sector, 1 to 3, or null in a room that is no plain fight. */
  readonly grade: Grade | null;
  readonly phase: RoomPhase;
  readonly doors: readonly DoorZone[];
  /** Whether the view is dark between two rooms. */
  readonly moving: boolean;
  readonly wave: { readonly wave: number; readonly of: number } | null;
  readonly boss: { readonly id: string; readonly health: number } | null;
  readonly lift: Point | null;
  readonly benchUsed: boolean;
  /** What E would do now. */
  readonly action: Action | null;
  /** What you have to spend on upgrades. */
  readonly scrap: number;
  readonly ended: 'won' | 'lost' | null;
  readonly stats: RunStats;
}

/** One enemy, as the test hook reports it. */
export interface EnemyState {
  /** Its type's id in enemies.json. */
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  /** In radians, like the player's aim. */
  readonly facing: number;
  /** Steps since it appeared: 0 in the step it did. */
  readonly age: number;
  /** False while it warms up: it cannot act, hurt or be hurt. */
  readonly active: boolean;
  /** Health left. */
  readonly health: number;
}

/**
 * What the browser tests can read from a running game, through
 * window.ironveil.state(). It is a copy, so a test cannot change the game.
 */
export interface TestState {
  readonly tick: number;
  /** The renderer Phaser chose: 'WebGL', 'Canvas', or 'starting' before it boots. */
  readonly renderer: string;
  /** The part id in each slot, or null where a slot is empty. */
  readonly build: Build;
  /** The mech's numbers, from its parts and tuning.ts: its speed, dash, armour, heat and gun. */
  readonly mech: MechStats;
  /** Where the run is, or null in the sandbox. */
  readonly run: RunState | null;
  readonly player: {
    readonly x: number;
    readonly y: number;
    /** Where the last step started. */
    readonly prevX: number;
    readonly prevY: number;
    readonly aim: number;
    /** Whether the last step was part of a dash. */
    readonly dashing: boolean;
    /**
     * Whether enemy bullets pass through the mech: early in a dash, after a
     * hit, while down, or by the debug toggle.
     */
    readonly invulnerable: boolean;
    /** Armour pips left. */
    readonly pips: number;
    /** The slots whose parts are offline, in slot order. */
    readonly offline: SlotName[];
    /** The slot whose part the last hit took, or null if it took pips. */
    readonly lastLost: SlotName | null;
    /** Whether the mech has gone down and the room is about to reset. */
    readonly down: boolean;
    /** How far the dash has recharged, 0 to 1. At 1 a press dashes in the next step. */
    readonly dashCharge: number;
  };
  readonly weapon: {
    /** From 0 to the heat capacity. */
    readonly heat: number;
    /** Whether an overheat has locked the gun. */
    readonly overheated: boolean;
    /** Steps since the last shot, or null before the first. */
    readonly sinceShot: number | null;
    /** How far back to ready each slow arm is, from 0 as it fires to 1. Null for any other. */
    readonly ready: PerSlot<number | null>;
  };
  /** Your beams that stand, or whose trace is not gone yet. */
  readonly beams: number;
  /** The back part's pulse, or null without one. */
  readonly pulse: {
    /** How far it has recharged, 0 to 1. At 1 a press of Q pulses in the next step. */
    readonly charge: number;
    /** How many times it has fired since the game started. */
    readonly fired: number;
  } | null;
  /** What your heads, back parts and couplings have done, by what it was: see src/sim/gear.ts. */
  readonly moments: Readonly<Record<string, number>>;
  /** What Q does now and how ready it is, or null when it does nothing. */
  readonly ability: AbilityState | null;
  /** Everything Q uses: more than one with a core that takes more back parts. */
  readonly abilities: readonly AbilityState[];
  /** The segments of guard there are, and the most there may be. */
  readonly guard: { readonly segments: number; readonly most: number };
  /** The scanner's warnings now, one for each enemy whose next pattern starts soon; null without a scanner. */
  readonly warnings:
    readonly { readonly steps: number; readonly headings: readonly number[] }[] | null;
  /** The parts on the floor, oldest first. */
  readonly salvage: readonly Salvage[];
  /** The refit bay, or null while it is closed. */
  readonly refit: {
    /** The slot picked. */
    readonly selected: SlotName;
    /** The id of the part on the floor it shows, or null for the part fitted in that slot. */
    readonly salvageId: number | null;
    /** Whether it is closing. */
    readonly closing: boolean;
    /** What a second press would do, or null: see works.ts. */
    readonly asked: Asked | null;
  } | null;
  /** Whether the debug panel's invulnerability toggle is on. */
  readonly invulnerableToggle: boolean;
  /** How many volleys of yours wait to be fired again: see echoes.ts. */
  readonly echoes: number;
  /** The cover blocks the simulation is using now. */
  readonly cover: readonly Rect[];
  /** The room's crates, broken ones too: where each is, how much it has taken and whether it has broken. */
  readonly crates: readonly (Rect & { readonly damage: number; readonly broken: boolean })[];
  readonly bullets: {
    /** How many enemy bullets, and how many of yours, are alive. */
    readonly enemy: number;
    readonly player: number;
    /** How many of the enemy bullets are phantoms. */
    readonly phantoms: number;
    /** The share of its speed an enemy bullet moves at in the next step: under 1 while a stillness slows them. */
    readonly pace: number;
    /** How many enemy bullets stress mode keeps flying; 0 when it is off. */
    readonly stress: number;
    /** Up to 32 bullets of each side, for tests that look at one. */
    readonly firstEnemy: readonly BulletState[];
    readonly firstPlayer: readonly BulletState[];
  };
  /** Every enemy, alive or warming up, oldest first. */
  readonly enemies: readonly EnemyState[];
  /** The bursts now showing where enemies died: each one's centre, and the dead enemy's radius. */
  readonly bursts: readonly { readonly x: number; readonly y: number; readonly radius: number }[];
  /** The codex's page, or null while it is closed. */
  readonly codex: CodexReport | null;
  /** The menu screen on top, or null while none is open. */
  readonly menu: string | null;
  /** The launch from the ship, while it is on the screen. */
  readonly launch: LaunchReport | null;
  /** Which cutscene plays, how many have, and the words over it. */
  readonly cutscene: CutsceneReport & { readonly words: string };
  /** Whether sound has started, the mute and volume, and how many sounds played or were skipped. */
  readonly sound: SoundState;
  /** What the 3D picture under the bullets is doing. */
  readonly picture: PictureReport;
  /** The camera's top-left corner in the room, the view's size in game pixels, and its zoom: 1 in play. */
  readonly camera: {
    readonly scrollX: number;
    readonly scrollY: number;
    readonly width: number;
    readonly height: number;
    readonly zoom: number;
  };
}

/** What main.ts adds to the state, since the scene knows nothing of it. */
export type AddedByMain = 'renderer' | 'sound' | 'codex' | 'menu' | 'launch' | 'cutscene';

/**
 * The read-only test hook: the game's state, and the times of its last
 * `count` frames, or as many as it keeps (tuning.debug.frameLog).
 */
export interface TestHook {
  state(): TestState | null;
  frames(count: number): FrameLog;
}

declare global {
  interface Window {
    ironveil?: TestHook;
  }
}

/** Puts the test hook on the window. */
export function exposeTestHook(hook: TestHook): void {
  window.ironveil = hook;
}

/**
 * What the browser tests read through window.ironveil, but the picture, which
 * the scene adds, and what main.ts adds: the world now, with the camera and
 * the death bursts the scene is showing.
 */
export function testStateOf(
  world: World,
  camera: TestState['camera'],
  bursts: TestState['bursts'],
): Omit<TestState, 'picture' | AddedByMain> {
  const { tick, player, arena, enemyBullets, playerBullets, enemies } = world;
  const stats = statsOf(world);
  const abilities = abilitiesOf(player, stats);
  return {
    tick,
    run: runStateOf(world),
    build: { ...player.build },
    mech: structuredClone(stats),
    player: {
      x: player.x,
      y: player.y,
      prevX: player.prevX,
      prevY: player.prevY,
      aim: player.aim,
      dashing: dashShare(player.dash, stats.dash) > 0,
      invulnerable: isPlayerInvulnerable(world, stats),
      pips: pipsLeft(player.armour, stats.armour),
      offline: offlineSlots(player.armour),
      lastLost: player.armour.lastLost,
      down: isDown(player.armour),
      dashCharge: dashCharge(player.dash, stats.dash),
    },
    weapon: {
      heat: player.weapon.heat.value,
      overheated: isOverheated(player.weapon.heat),
      sinceShot: player.weapon.heat.sinceShot,
      ready: readyShares(player.weapon, stats.guns, lockLeft(player.weapon.heat, stats.heat)),
    },
    beams: world.field.beams.length,
    pulse: stats.backs.back.pulse && {
      charge: pulseCharge(player.backs.back.pulse, stats.backs.back.pulse),
      fired: world.tally.pulses,
    },
    moments: { ...world.tally.moments },
    ability: abilities[0] ?? null,
    abilities,
    guard: { segments: player.guard.segments, most: stats.guard.most },
    warnings: stats.scanner ? warningsOf(world, stats.scanner.warnMs) : null,
    salvage: world.floor.items.map((item) => ({ ...item })),
    refit: world.refit && {
      salvageId: world.refit.salvageId,
      selected: world.refit.selected,
      closing: world.refit.closing !== null,
      asked: world.refit.asked,
    },
    invulnerableToggle: world.invulnerable,
    echoes: world.echoes.length,
    cover: arena.cover.map((block) => ({ ...block })),
    crates: world.crates.map(({ rect, damage, sinceBroken }) => ({
      ...rect,
      damage,
      broken: sinceBroken !== null,
    })),
    bullets: {
      enemy: enemyBullets.count,
      player: playerBullets.count,
      phantoms: phantomsIn(enemyBullets),
      pace: bulletPace(player.backs, stats.backs),
      stress: world.stress,
      firstEnemy: firstBullets(enemyBullets),
      firstPlayer: firstBullets(playerBullets),
    },
    enemies: enemies.map((enemy) => ({
      id: enemy.def.id,
      x: enemy.x,
      y: enemy.y,
      radius: enemy.def.radius,
      facing: enemy.facing,
      age: enemy.age,
      active: isActive(enemy, world.tuning.enemies),
      health: healthOf(enemy) - enemy.harm,
    })),
    bursts,
    camera,
  };
}

function runStateOf(world: World): RunState | null {
  const { run } = world;
  if (!run) return null;
  const boss = bossOf(world);
  return {
    seed: run.seed,
    level: run.level,
    sector: run.sector,
    roomId: run.roomId,
    kind: currentRoom(run).kind,
    prize: currentRoom(run).prize,
    grade: currentRoom(run).grade,
    phase: run.phase,
    doors: doorZones(world),
    moving: run.transition !== null,
    wave: waveOf(run),
    boss: boss && { id: boss.def.id, health: healthOf(boss) - boss.harm },
    lift: run.lift && { ...run.lift },
    benchUsed: run.rooms[run.roomId]?.benchUsed ?? false,
    action: actionFor(world),
    scrap: run.scrap,
    ended: run.ended,
    stats: { ...run.stats },
  };
}

/** The scanner's warnings now. */
function warningsOf(world: World, warnMs: number): NonNullable<TestState['warnings']> {
  return world.enemies.flatMap((enemy) => {
    const next = forecast(enemy, world.content, world.tuning.enemies, world.player, warnMs);
    return next ? [{ steps: next.steps, headings: next.headings }] : [];
  });
}

/** Up to 32 of a store's bullets, for the test hook. */
function firstBullets(bullets: BulletStore): BulletState[] {
  return Array.from({ length: Math.min(bullets.count, 32) }, (_, i) => ({
    x: bullets.x[i],
    y: bullets.y[i],
    prevX: bullets.prevX[i],
    prevY: bullets.prevY[i],
    radius: bullets.radius[i],
    phantom: bullets.phantom[i] > 0,
  }));
}

/** How many of a store's bullets are phantoms. */
function phantomsIn(bullets: BulletStore): number {
  let count = 0;
  for (let i = 0; i < bullets.count; i++) if (bullets.phantom[i] > 0) count += 1;
  return count;
}
