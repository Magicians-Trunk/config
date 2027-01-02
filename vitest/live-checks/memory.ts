/** The memory that some processes hold together. */
import { systemTool } from './processes.ts';
import type { RunningProcess } from './processes.ts';

/** macOS' own tool for the memory of processes. */
const FOOTPRINT = '/usr/bin/footprint';

/** The memory of all the processes asked about, or of the one. */
const TOTAL = /Summary Footprint: (\d+) B|Footprint: (\d+) B/g;

/** The memory in RAM of each process, added up. */
const inRam = (processes: readonly RunningProcess[]) =>
  processes.reduce((sum, { memory }) => sum + memory, 0);

/**
 * The memory that `processes` hold, in bytes. On macOS it is their physical footprint, which counts
 * compressed and swapped memory too, and a shared page once. On another system, or where the tool
 * fails, it is the memory of each in RAM. That leaves out swapped memory, and counts a shared page
 * for each process. A virtual machine that runs already, such as Docker's, is no process of the run,
 * so neither counts what a container holds.
 */
export async function memoryOf(processes: readonly RunningProcess[]): Promise<number> {
  if (process.platform !== 'darwin') {
    return inRam(processes);
  }
  try {
    const { printed } = await systemTool(FOOTPRINT, [
      '--noCategories',
      '-f',
      'bytes',
      ...processes.flatMap(({ pid }) => ['-p', String(pid)]),
    ]);
    const found = [...printed.matchAll(TOTAL)].map(([, summary, one]) => Number(summary ?? one));
    return found.at(-1) ?? inRam(processes);
  } catch {
    // Such as when each process has ended by now.
    return inRam(processes);
  }
}
