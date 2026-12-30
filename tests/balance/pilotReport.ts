import { writeFileSync } from 'node:fs';
import { OUT, played, wanted } from './pilotJobs';
import { cells } from './pilotStats';
import { tables } from './pilotTables';

/** After both processes are done: the JSON file, and the tables. */
export async function teardown(): Promise<void> {
  const records = played();
  const all = cells(records);
  writeFileSync(
    OUT,
    JSON.stringify({ wanted: wanted().length, played: records.length, cells: all, records }),
  );
  console.log(`\n${records.length} of ${wanted().length} runs played; JSON in ${OUT}`);
  console.log(tables(all));
}
