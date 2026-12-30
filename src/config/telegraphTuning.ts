import { color, num } from './spec';

/**
 * How the stage shows what is coming, and who is what (plan, Phase 4). How
 * long each warning lasts is the attack's own `windupMs`, in enemies.json.
 */
export const telegraphSpec = {
  telegraph: {
    /** What an enemy is about to do: the line of a shot, the lane of a charge, the circle of a stamp or a shell. */
    color: color('#ffb938'),
    /** How strong a warning is in the moment before it comes. It starts at a third of this. */
    alpha: num(0.75, 0.05, 1, 0.05, ''),
    /** How strongly the inside of a lane or a circle is filled, next to its edge. */
    fill: num(0.14, 0, 1, 0.01, ''),
    edgeWidth: num(2, 0.5, 6, 0.5, 'px'),
    /** The light round what a Warden shields, the reach of its shield, and the line between the two. */
    shieldColor: color('#46d39a'),
    /** The ring under an elite. */
    eliteColor: color('#ff6200'),
    /** How strongly an elite's panels are lit. */
    eliteLight: num(0.6, 0, 1, 0.05, ''),
    /** How high a lobbed shell rises over the bullets, halfway there. */
    shellRise: num(130, 0, 400, 5, 'px'),
    /** How far a gun kicks back into its enemy when it fires, in the model's units. */
    kick: num(0.5, 0, 2, 0.05, ''),
  },
  /** What your own parts do round the mech: blades, shields and Q's abilities. How far each reaches is in parts.json. */
  gear: {
    /** A blade's light stays this long after it has stopped cutting. */
    sweepFadeMs: num(110, 0, 500, 10, 'ms'),
    shieldWidth: num(3, 0.5, 10, 0.5, 'px'),
    /** How long a shield stays bright after it stops a bullet. */
    blockMs: num(140, 0, 500, 10, 'ms'),
    /** The aegis is drawn this far round the mech. It guards the whole mech, whatever this says. */
    aegisRadius: num(30, 10, 80, 1, 'px'),
    /** How long the ring of an aegis that broke takes to fade. */
    breakMs: num(260, 0, 1000, 10, 'ms'),
    /** How long a vent's ring takes to reach its edge. */
    ventMs: num(320, 50, 1000, 10, 'ms'),
    /** The HUD's bar for the vent, once it is ready. The pulse's is pulse.color, and the aegis's your bullets' colour. */
    ventColor: color('#ff8a3c'),
  },
};
