import type { MachineId } from '../data/modelIds';
import type { EnemyDef } from '../data/schemas';
import { bulwark } from './forms/machines/bulwark';
import { drover } from './forms/machines/drover';
import { gatekeeper } from './forms/machines/gatekeeper';
import { gnat } from './forms/machines/gnat';
import { husk } from './forms/machines/husk';
import { lancer } from './forms/machines/lancer';
import { loom } from './forms/machines/loom';
import { minelayer } from './forms/machines/minelayer';
import { mortar } from './forms/machines/mortar';
import { ram } from './forms/machines/ram';
import { sentry } from './forms/machines/sentry';
import { turnstile } from './forms/machines/turnstile';
import { twain } from './forms/machines/twain';
import { warden } from './forms/machines/warden';
import type { MachineModel } from './machine';

/** Every enemy's model, by the name content uses for it. The last five are bosses, and the Twain is a pair: see `second`. */
export const MACHINES: Readonly<Record<MachineId, MachineModel>> = {
  husk,
  gnat,
  ram,
  sentry,
  lancer,
  mortar,
  bulwark,
  minelayer,
  warden,
  gatekeeper,
  loom,
  drover,
  turnstile,
  twain,
};

/** The machine an enemy is drawn as, or null for one that is a mech. */
export const machineOf = (model: EnemyDef['model']): MachineId | null =>
  'machine' in model ? model.machine : null;
