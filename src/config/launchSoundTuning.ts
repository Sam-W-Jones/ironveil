import { choice, num } from './spec';

/** The pieces of music a launch may have: each is a file in src/launch/takes. */
export const TAKE_IDS = ['cold', 'drive', 'machine'] as const;
export type TakeId = (typeof TAKE_IDS)[number];

/** The sounds of the launch and its own piece of music. launchTuning.ts takes it in. */
export const launchSoundSpec = {
  launchSound: {
    /** All of the launch's sounds together, under the effects' volume. */
    volume: num(0.55, 0, 2, 0.05, ''),
    /** Each by itself: the hoist and the landing, the clamps, the small close sounds, and the outer doors. */
    hoist: num(0.13, 0, 1, 0.01, ''),
    land: num(0.5, 0, 1, 0.01, ''),
    lock: num(0.42, 0, 1, 0.01, ''),
    wake: num(0.14, 0, 1, 0.01, ''),
    vent: num(0.26, 0, 1, 0.01, ''),
    doors: num(0.18, 0, 1, 0.01, ''),
    /** The rails: the contact each ring makes as it catches, and the current that then runs through them all. */
    ring: num(0.17, 0, 1, 0.01, ''),
    hum: num(0.1, 0, 0.5, 0.005, ''),
    /** The current keeps to one low note. What grows with each ring is its rasp, from the first of these to the second. */
    humHz: num(37, 30, 120, 1, 'Hz'),
    humShut: num(150, 60, 1000, 10, 'Hz'),
    humOpen: num(1500, 200, 6000, 50, 'Hz'),
    /** How rough struck metal rings: how far its second note bends its first. */
    metal: num(5, 0, 16, 0.5, ''),
    /** How much is left of everything in the breath before the shot. */
    hush: num(0.03, 0, 1, 0.01, ''),
    /** The shot: its crack, and the long low body under it. */
    crack: num(0.56, 0, 1.5, 0.01, ''),
    body: num(0.85, 0, 1.5, 0.01, ''),
    /** It goes past; the roar of the ride; the thump as it leaves, thin and far off; and the engines, outside. */
    pass: num(0.42, 0, 1.5, 0.01, ''),
    ride: num(0.2, 0, 1, 0.01, ''),
    muzzle: num(0.34, 0, 1, 0.01, ''),
    engines: num(0.1, 0, 1, 0.01, ''),
    /** The air it falls through, and its last burn against the fall. */
    wind: num(0.34, 0, 1, 0.01, ''),
    brake: num(0.3, 0, 1, 0.01, ''),
  },
  launchMusic: {
    /** Which piece the next launch has. ?score= in the address picks one too. */
    take: choice('drive', TAKE_IDS),
    /** The whole piece, under the music's own volume. */
    volume: num(3, 0, 12, 0.1, ''),
    /** What each piece is turned to, for all of them to be as loud: they are to be chosen by what they are. */
    coldLevel: num(1.02, 0, 3, 0.01, ''),
    driveLevel: num(0.98, 0, 3, 0.01, ''),
    machineLevel: num(0.87, 0, 3, 0.01, ''),
    /** How far each kick pushes the bass voices down, and what share of that the held ones take... */
    dip: num(0.75, 0, 1, 0.05, ''),
    dipHigh: num(0.6, 0, 1, 0.05, ''),
    /** ...how long they stay down, and how long they take to be most of the way back. */
    dipHoldMs: num(50, 0, 300, 5, 'ms'),
    dipBackMs: num(90, 5, 600, 5, 'ms'),
    /** How hard the drums and the bass voices are driven together, each on a bus of their own. */
    driveDrums: num(0.25, 0, 1, 0.05, ''),
    driveLow: num(0.2, 0, 1, 0.05, ''),
    /** Nothing above these is let out of the drums, of the bass voices, or of the held ones. */
    toneDrums: num(5000, 200, 16000, 100, 'Hz'),
    toneLow: num(3800, 200, 16000, 100, 'Hz'),
    toneHigh: num(5200, 200, 16000, 100, 'Hz'),
    /** The dark room: how much of it is heard, how long it rings, and how bright it is to begin with. */
    room: num(0.5, 0, 2, 0.05, ''),
    roomS: num(3.2, 0.2, 8, 0.1, 's'),
    roomHz: num(1700, 200, 12000, 100, 'Hz'),
    /** How much each bus gives to the room: the drums, the bass voices and the held ones. */
    roomDrums: num(0.25, 0, 1, 0.05, ''),
    roomLow: num(0.05, 0, 1, 0.05, ''),
    roomHigh: num(0.6, 0, 1, 0.05, ''),
    /** The snare's own room: how much there is of it, and after how long it is cut off. */
    gate: num(2.4, 0, 8, 0.1, ''),
    gateMs: num(210, 40, 800, 10, 'ms'),
    gateHz: num(2600, 400, 12000, 100, 'Hz'),
    /** How quickly the music is shut for the held breath, where nothing slides, and how quickly it is back. */
    chokeMs: num(8, 1, 200, 1, 'ms'),
    backMs: num(4, 1, 100, 1, 'ms'),
    /** How much of the music is left in the place of a ring that does not light. */
    hole: num(0.12, 0, 1, 0.01, ''),
    /** Sounds and notes are made this far ahead on the audio clock. */
    aheadMs: num(140, 30, 600, 10, 'ms'),
    /** How long it all takes to die away when the launch is skipped. */
    stopMs: num(180, 20, 1000, 10, 'ms'),
    /** How long the last of it rings on under the run, when the launch was seen to its end. */
    overS: num(2.4, 0.2, 8, 0.1, 's'),
  },
  /** The instruments of that music: how loud each is, and what it is made of. */
  launchVoices: {
    /** Every filter opens from the first of these, at 0, to the second, at 1. */
    shutHz: num(70, 20, 400, 5, 'Hz'),
    openHz: num(5000, 500, 14000, 100, 'Hz'),
    /** How many times too loud a voice at full drive goes into its distortion. */
    driveMost: num(24, 2, 80, 1, '×'),
    sub: num(0.6, 0, 2, 0.01, ''),
    /** The saw bass: its three saws drift in and out of step this often, and its filter rings this much. */
    bass: num(0.5, 0, 2, 0.01, ''),
    bassBeat: num(0.9, 0, 8, 0.05, 'Hz'),
    bassBite: num(2, 0.1, 12, 0.1, ''),
    /** The sixteenth-note pulse: its filter snaps shut from this many octaves up in each note. */
    pulse: num(0.5, 0, 2, 0.01, ''),
    pulseSnap: num(1.6, 0, 5, 0.1, 'oct'),
    pulseBite: num(3, 0.1, 12, 0.1, ''),
    drone: num(0.4, 0, 2, 0.01, ''),
    /** The kick: where it ends up, how many times higher it starts and for how long, its tail, and its click. */
    kick: num(0.95, 0, 2, 0.01, ''),
    kickHz: num(44, 25, 90, 1, 'Hz'),
    kickFall: num(7, 1, 20, 0.5, '×'),
    kickFallMs: num(45, 5, 300, 5, 'ms'),
    kickMs: num(420, 60, 2000, 10, 'ms'),
    kickClick: num(0.4, 0, 2, 0.05, ''),
    /** The snare: its skin's note, how long its rattle is, and how much of it goes to the room that is cut off. */
    snare: num(0.7, 0, 2, 0.01, ''),
    snareHz: num(168, 80, 400, 1, 'Hz'),
    /** Where its rattle lies: high and it hisses, low and it is a slab. */
    snareWires: num(1900, 400, 8000, 100, 'Hz'),
    snareMs: num(130, 20, 600, 5, 'ms'),
    hat: num(0.3, 0, 2, 0.01, ''),
    hatHz: num(6200, 1000, 12000, 100, 'Hz'),
    hatMs: num(45, 5, 600, 5, 'ms'),
    /** Struck metal: how far its second note is from its first, how much it bends it, and how long it rings. */
    metal: num(0.45, 0, 2, 0.01, ''),
    metalRatio: num(1.47, 0.1, 9, 0.01, '×'),
    metalIndex: num(9, 0, 20, 0.5, ''),
    metalMs: num(700, 40, 4000, 20, 'ms'),
    /** The brass: how far its three saws are apart, and how far each drifts while it is held. */
    brass: num(0.36, 0, 2, 0.01, ''),
    brassApart: num(11, 0, 60, 1, 'cents'),
    brassDrift: num(7, 0, 60, 1, 'cents'),
    /** The pad: how often its pulses go from thin to wide and back. */
    pad: num(0.34, 0, 2, 0.01, ''),
    padRate: num(0.35, 0.02, 6, 0.01, 'Hz'),
    /** The lead: how long it takes from one note to the next, and how far a held note sways. */
    lead: num(0.4, 0, 2, 0.01, ''),
    leadGlideMs: num(70, 1, 600, 1, 'ms'),
    leadSway: num(16, 0, 100, 1, 'cents'),
    sweep: num(0.8, 0, 2, 0.01, ''),
    /** Only `cold`: how far each ring throws its chord open, and what is left of that between the first ones and the last. */
    surge: num(0.34, 0, 1, 0.01, ''),
    surgeFirst: num(0.22, 0, 1, 0.01, ''),
    surgeLast: num(0.5, 0, 1, 0.01, ''),
    /** The wind round its far tone, and how far that tone sags. */
    farWind: num(6, 0, 20, 0.5, ''),
    farSag: num(10, 0, 100, 1, 'cents'),
    /** How long its call takes from one note to the next, and to open on each. */
    callGlideMs: num(50, 1, 600, 1, 'ms'),
    callOpenMs: num(110, 5, 1000, 5, 'ms'),
    /** Only `machine`: its horn, how often a second and how deep that is torn, and where its throat is and how narrow. */
    horn: num(0.75, 0, 2, 0.01, ''),
    hornTornHz: num(31, 1, 120, 1, 'Hz'),
    hornTorn: num(0.75, 0, 1, 0.05, ''),
    hornHz: num(440, 100, 3000, 10, 'Hz'),
    hornBite: num(2.6, 0.1, 12, 0.1, ''),
    hornDrive: num(5, 1, 40, 0.5, '×'),
    /** What is left of its shot: how loud, how deep it is torn, and how much of it is air and how much notes. */
    tear: num(0.6, 0, 2, 0.01, ''),
    tearTorn: num(0.9, 0, 1, 0.05, ''),
    tearAir: num(0.45, 0, 2, 0.05, ''),
    tearNotes: num(0.5, 0, 2, 0.05, ''),
    tearDrive: num(7, 1, 40, 0.5, '×'),
    /** Its filter, at the shot, once that has gone by, and at the muzzle. */
    tearHz: num(5200, 200, 14000, 100, 'Hz'),
    tearDullHz: num(1000, 100, 8000, 50, 'Hz'),
    tearEdgeHz: num(2800, 100, 14000, 100, 'Hz'),
  },
};
