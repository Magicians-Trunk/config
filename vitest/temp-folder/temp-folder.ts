import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Makes a new folder in TMPDIR and makes it TMPDIR, so whatever is made there next, by this
 * process or a command it starts, is in it. The function it returns removes the folder with all
 * in it, and gives TMPDIR back as it was.
 */
export function ownTempFolder(): () => void {
  const outer = process.env.TMPDIR;
  const folder = mkdtempSync(join(tmpdir(), 'vitest-'));
  process.env.TMPDIR = folder;
  return () => {
    if (outer === undefined) {
      delete process.env.TMPDIR;
    } else {
      process.env.TMPDIR = outer;
    }
    rmSync(folder, { recursive: true, force: true });
  };
}

/** The variable that names the folder a test run's setup made as TMPDIR. */
export const RUN_TEMP_FOLDER = 'MAGICIANS_TEST_RUN_TMPDIR';

/**
 * Makes a folder of the test run's own TMPDIR with `ownTempFolder`, and names it in
 * `RUN_TEMP_FOLDER`. A run with several projects, such as `vp test` from the repository's root,
 * runs this once for each project: each later one finds the run's folder is TMPDIR already, makes
 * no folder, and gives back nothing to do. The function that the first one gives back removes
 * the folder, and gives TMPDIR and `RUN_TEMP_FOLDER` back as they were.
 */
export function runTempFolder(): (() => void) | undefined {
  const outer = process.env[RUN_TEMP_FOLDER];
  if (outer !== undefined && outer === process.env.TMPDIR) {
    return undefined;
  }
  const done = ownTempFolder();
  process.env[RUN_TEMP_FOLDER] = process.env.TMPDIR;
  return () => {
    done();
    if (outer === undefined) {
      delete process.env[RUN_TEMP_FOLDER];
    } else {
      process.env[RUN_TEMP_FOLDER] = outer;
    }
  };
}
