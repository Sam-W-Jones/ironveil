import launchesFile from '../data/launches.json';
import { parseLaunches, type LaunchSet } from './schema';

/** The launch words, checked. Throws if the file is invalid: the game should not start on bad data. */
export const loadBuiltInLaunches = (): readonly LaunchSet[] => parseLaunches(launchesFile);
