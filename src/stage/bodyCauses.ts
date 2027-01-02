import type { Tuning } from '../config/tuning';
import type { GunPlace, Side } from '../models/motion';
import type { Carriage } from './dashPoses';

/** What happens to a body in one moment: all that it answers to. Directions are the stage's, along x and z. */
export interface Causes {
  /** Seconds, and how many of them since the last moment. */
  time: number;
  dt: number;
  /** The way it goes over the ground, 1 being full speed. */
  wayX: number;
  wayZ: number;
  /** The turn about the vertical that it aims along. */
  aim: number;
  /** How hard the gun in each place has fired since the last moment, from 0 to 1. */
  readonly shot: Record<GunPlace, number>;
  /** How far each slow gun still is from being itself again after a shot, from 1 as it fires to 0. */
  readonly spent: Record<GunPlace, number>;
  /** How much of its whole wait is still to come, from 1 to 0: it is held back by as much. */
  readonly waits: Record<GunPlace, number>;
  /** How far the torso is drawn back behind an arm that strikes one slow blow, and below 0 how far it has gone through with it. */
  readonly wind: Record<Side, number>;
  /** Whether each arm has something in its hand, to be raised and pointed. */
  readonly holds: Record<Side, boolean>;
  /** Whether it is firing, so that its chest has to keep up with its aim. */
  fires: boolean;
  /** Which way a hit has just thrown it, or 0 and 0. */
  hitX: number;
  hitZ: number;
  /** Seconds since its last dash began, or null, how long one takes, and the way it goes. */
  dash: number | null;
  dashTime: number;
  dashX: number;
  dashZ: number;
  /** Whether its dash is a jump that lifts all of it by itself: see leap.ts. */
  jumps: boolean;
  /** What it goes about on. */
  carriage: Carriage;
  /** How far its weight is over the feet on its left (1) or its right (-1), and how far those that step are up. */
  treadSide: number;
  treadUp: number;
}

export const createCauses = (): Causes => ({
  time: 0,
  dt: 0,
  wayX: 0,
  wayZ: 0,
  aim: 0,
  shot: { left: 0, right: 0, neck: 0, rack: 0 },
  spent: { left: 0, right: 0, neck: 0, rack: 0 },
  waits: { left: 0, right: 0, neck: 0, rack: 0 },
  wind: { left: 0, right: 0 },
  holds: { left: false, right: false },
  fires: false,
  hitX: 0,
  hitZ: 0,
  dash: null,
  dashTime: 0,
  dashX: 0,
  dashZ: 0,
  jumps: false,
  carriage: 'lunge',
  treadSide: 0,
  treadUp: 0,
});

/** The numbers a body goes by: see bodyTuning.ts. */
export type BodyLook = Pick<
  Tuning,
  'body' | 'turning' | 'recoil' | 'loose' | 'idle' | 'heavy' | 'dashPose' | 'stage'
>;

/** Whether it stands on the floor, rather than hangs from thrusters: then it leaves its load behind, and does not throw itself. */
export const onFloor = (carriage: Carriage): boolean =>
  carriage === 'leap' || carriage === 'shove' || carriage === 'lurch';
