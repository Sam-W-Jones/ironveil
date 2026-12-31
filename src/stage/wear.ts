import type { Content } from '../data/content';
import type { Gait } from '../data/partSchemas';
import type { LegJets } from '../models/forms/legJets';
import type { UnderId } from '../models/frame';
import type { ArmChoice, MechChoice, MechSlot } from '../models/mech';
import type { GunPlace } from '../models/motion';
import type { PartId } from '../models/partForms';
import type { DressId } from '../data/modelIds';
import { isVeilTouched, partOf, SLOT_NAMES, type Build, type SlotName } from '../sim/build';
import type { GearSlot } from '../sim/slots';

/** The model's name for each of the game's slots. */
export const MODEL_SLOT: Readonly<Record<SlotName, MechSlot>> = {
  core: 'core',
  legs: 'legs',
  leftArm: 'left',
  rightArm: 'right',
  head: 'head',
  back: 'back',
};

/** The game's slot for each place a gun may be. */
export const GUN_SLOT: Readonly<Record<GunPlace, GearSlot>> = {
  left: 'leftArm',
  right: 'rightArm',
  neck: 'head',
  rack: 'back',
};

/** What a mech stands on in place of two legs, for the legs that are not a pair. */
export const UNDER_OF: Readonly<Partial<Record<Gait, UnderId>>> = {
  quad: 'quad',
  six: 'six',
  tracks: 'tracks',
};

/** What a pair of legs flies on. */
export const JETS_OF: Readonly<Partial<Record<Gait, LegJets>>> = {
  fly: 'bell',
  hover: 'skirt',
  dart: 'needle',
  slip: 'slip',
};

/**
 * What a build looks like, from its parts' models. A mech with no head part
 * still has its core's own head, with nothing lit in it. Some cores put an arm
 * or a back part where another part would be, and it is drawn there.
 */
export function wearOf(build: Build, content: Content): MechChoice {
  const core = partOf(content, build.core, 'core').model.frame;
  const legs = partOf(content, build.legs, 'legs').model;
  const under = UNDER_OF[legs.gait];
  const jets = JETS_OF[legs.gait];
  const partIn = (slot: SlotName) => content.parts.get(build[slot] ?? '');
  const arm = (slot: SlotName): ArmChoice | null => {
    const part = partIn(slot);
    if (part?.slot === 'back') return { form: part.model.form, mount: 'shoulder' };
    return part?.slot === 'arm' ? part.model : null;
  };
  /** What stands where a slot's usual part would be. */
  const stand = (slot: 'head' | 'back'): PartId | undefined => {
    const part = partIn(slot);
    if (part?.slot === 'arm' || (part?.slot === 'back' && slot === 'head')) return part.model.form;
    return undefined;
  };
  const head = partIn('head');
  const helm =
    head?.slot === 'head' && 'form' in head.model ? { helm: head.model.form } : undefined;
  const back = partIn('back');
  const [neck, rack] = [stand('head'), stand('back')];
  const dress: Partial<Record<'core' | 'legs' | 'head', DressId>> = {};
  for (const slot of ['core', 'legs', 'head'] as const) {
    const model = partIn(slot)?.model;
    if (model && 'dress' in model && model.dress) dress[slot] = model.dress;
  }
  return {
    body: {
      core,
      // What is not a pair of legs is measured from the Kestrel's waist.
      legs: under ? 'kestrel' : legs.frame,
      ...(under ? { under } : { jets }),
      head: head?.slot === 'head' && 'frame' in head.model ? head.model.frame : core,
      ...((neck ?? helm) && { headless: true }),
    },
    left: arm('leftArm'),
    right: arm('rightArm'),
    back: back?.slot === 'back' ? back.model.form : null,
    ...(neck && { neck }),
    ...helm,
    ...(rack && { rack }),
    ...(Object.keys(dress).length > 0 && { dress }),
    veiled: SLOT_NAMES.filter((slot) => {
      const part = partIn(slot);
      return part !== undefined && isVeilTouched(part);
    }).map((slot) => MODEL_SLOT[slot]),
  };
}
