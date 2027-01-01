import { color, num } from './spec';

/**
 * How the fall from the ship to the ground looks. launchTuning.ts takes it in. Lengths are in model units, of which a
 * mech stands about eleven tall. How much of the light each part of the fall has is in launchShotTuning.ts, with that of the other shots.
 */
export const launchFallSpec = {
  launchFall: {
    /** How far the planet's cloud stands out in relief: more, and its folds flicker as they go by. How much of the ground it covers at the top of the fall, and how bright the lights on its dark side are. */
    relief: num(0.75, 0, 4, 0.05, ''),
    cover: num(0.5, 0, 1, 0.01, ''),
    cities: num(1, 0, 4, 0.05, ''),
    /** The burning air: its colour, which is no pure red, for that flickers worst; how bright it is on the mech's foremost plates, in the sheath round it, and in what streams off it. */
    airColour: color('#ff8634'),
    edges: num(0.6, 0, 4, 0.05, ''),
    sheath: num(1, 0, 4, 0.05, ''),
    stream: num(0.8, 0, 4, 0.05, ''),
    /** The cloud: its colour where it is thickest, which must stay dark, for it fills the whole picture in a moment; and how thick its layers are. */
    cloudColour: color('#454b54'),
    cloud: num(1, 0, 2, 0.05, ''),
    /** The ground at night: how bright it is by itself, its lamps, the light they throw round them, and its windows. */
    ground: num(1, 0, 6, 0.05, ''),
    lamps: num(1, 0, 6, 0.05, ''),
    pools: num(1, 0, 6, 0.05, ''),
    panes: num(1, 0, 6, 0.05, ''),
    /** How small a lamp may be drawn, in pixels: less, and it would flicker as it goes by. */
    least: num(1.7, 0.5, 6, 0.1, ''),
    /** The haze over the ground: how thick it is, its colour, and its colour where there is light under it. */
    haze: num(0.00018, 0, 0.002, 0.00001, ''),
    hazeColour: color('#30363f'),
    hazeLit: color('#4a3324'),
    /** How far the smoke of the works is lit from below. */
    smoke: num(1, 0, 4, 0.05, ''),
    /** How far the last burn lights the ground under it. */
    landing: num(1, 0, 4, 0.05, ''),
  },
};
