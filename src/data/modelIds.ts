/**
 * The names content uses for 3D models. They are plain words here so that
 * the simulation and its tests can load content without loading three.js.
 * src/models holds the shapes, and its types make sure each name has one.
 */

/** The three bodies a core, a pair of legs or a head can come from: light, medium and heavy. */
export const FRAME_IDS = ['swift', 'kestrel', 'condor'] as const;
export type FrameId = (typeof FRAME_IDS)[number];

/** What an arm or a back part can look like. */
export const FORM_IDS = [
  'razor-fins',
  'vector-jets',
  'atlas-boosters',
  'spotter-drone',
  'aegis-projector',
  'flak-battery',
  'sensor-mast',
  'missile-pod',
  'siege-mortar',
  'arc-blade',
  'plasma-caster',
  'bulwark-shield',
  'needle-carbine',
  'rail-rifle',
  'rotary-cannon',
  'wrecking-ball',
  'rip-saw',
  'pile-driver',
  'grapple',
  'shock-maul',
  'rush-pack',
  // Phase 12: four heads with a shape of their own, and four back parts.
  'laser-sight',
  'fire-director',
  'near-sight',
  'pyrometer',
  'missile-rack',
  'capacitor-bank',
  'cross-feed',
  'drone-cradle',
  // And the strange ones.
  'orrery',
  'homecoming',
  'sinkhole',
  'borrowed-hand',
  'opposite-number',
  'exchange',
] as const;
export type FormId = (typeof FORM_IDS)[number];

/** What a core, a pair of legs or a head can wear over its plain frame, to have an outline of its own. */
export const DRESS_IDS = [
  'balance-wheel',
  'lean-fins',
  'gun-tower',
  'relays',
  'folded-legs',
  'runners',
  'duct',
  'range-bar',
] as const;
export type DressId = (typeof DRESS_IDS)[number];

/** What a sector is built of: its floor, its walls, and what stands about in it as cover. */
export const PLACE_IDS = ['yards', 'halls', 'deep'] as const;
export type PlaceId = (typeof PLACE_IDS)[number];

/** Enemies' models. The last five are bosses. */
export const MACHINE_IDS = [
  'husk',
  'gnat',
  'ram',
  'sentry',
  'lancer',
  'mortar',
  'bulwark',
  'minelayer',
  'warden',
  'gatekeeper',
  'loom',
  'drover',
  'turnstile',
  'twain',
] as const;
export type MachineId = (typeof MACHINE_IDS)[number];

/** What can be drawn at an elite's feet, by its shape and how it moves. */
export const SIGN_IDS = ['doubleRing', 'crackle', 'streaks', 'heartbeat'] as const;
export type SignId = (typeof SIGN_IDS)[number];
