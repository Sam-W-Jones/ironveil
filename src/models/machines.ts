import type { MachineId } from '../data/modelIds';
import { husk } from './forms/machines/husk';
import type { MachineModel } from './machine';

/** Every enemy's model, by the name content uses for it. */
export const MACHINES: Readonly<Record<MachineId, MachineModel>> = { husk };
