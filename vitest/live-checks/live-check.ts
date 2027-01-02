/**
 * What a live check uses to give back what it starts: a server, a browser, a thread, a container or a
 * folder ends after the check, also when it fails or goes over its time limit. The run itself ends
 * each process (see `createLiveConfig`).
 *
 * @module
 */
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, onTestFinished, TestRunner } from 'vite-plus/test';
import { bodyOver } from './check-body.ts';

export { checkSignal, stoppableBody } from './check-body.ts';
export { eventually, runTool } from './run-tool.ts';
export type { ToolOptions } from './run-tool.ts';

const MINUTE = 60_000;

/** How long the end of what a check started may take, in milliseconds, such as that of a cluster. */
const END_LIMIT_MS = 15 * MINUTE;

/**
 * The options of a run that a check waits for with `spawnSync` or `execFileSync`. Such a run holds up
 * the check's own time limit, so it takes a limit of its own.
 */
export const ENDS_IN_TIME = { timeout: MINUTE, killSignal: 'SIGKILL' } as const;

/** Ends one thing that a check started. */
export type End = () => unknown;

/** What the file started outside a check, such as in a `beforeAll`. */
const startedByFile: End[] = [];

/** Whether the file's checks are over, so nothing ends what starts now. */
let isFileOver = false;

// oxlint-disable-next-line magicians/no-raised-timeouts -- a live check gives back a real install or container
afterAll(async () => {
  isFileOver = true;
  const failed: unknown[] = [];
  for (const end of startedByFile.splice(0).toReversed()) {
    try {
      await end();
    } catch (error) {
      failed.push(error);
    }
  }
  if (failed.length > 0) {
    throw new AggregateError(failed, 'The file could not end all that it started.');
  }
}, END_LIMIT_MS);

/**
 * Ends what a check started, after the check. What starts outside a check, such as in a `beforeAll`,
 * ends after the last check of the file. The last one started ends first. After a `stoppableBody`, the
 * body of the check is over before anything ends.
 *
 * @param end - Ends it. Call this function as soon as there is something to end.
 */
export function endAfterCheck(end: End): void {
  if (TestRunner.getCurrentTest() !== undefined) {
    onTestFinished(async () => {
      await bodyOver();
      await end();
    }, END_LIMIT_MS);
  } else if (isFileOver) {
    // A hook over its time limit goes on, so what it starts late ends at once.
    void end();
  } else {
    startedByFile.push(end);
  }
}

/**
 * A new folder in TMPDIR, by its real path, which goes after the check with all in it.
 *
 * @param prefix - The start of its name.
 */
export function checkFolder(prefix: string): string {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), prefix)));
  // A process that the run is about to end can still write a file.
  endAfterCheck(() => rmSync(folder, { recursive: true, force: true, maxRetries: 3 }));
  return folder;
}
