import { it } from 'vitest';
import { runShard } from './pilotJobs';

/** One of the two processes of `npm run balance:pilot`: see pilotJobs.ts. */
it('plays its share of the runs', () => runShard(0), 7_200_000);
