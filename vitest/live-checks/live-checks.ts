/**
 * The Vitest settings of a package's live checks, which run real tools on this computer.
 *
 * @module
 */
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig } from 'vite-plus/test/config';
import type { ViteUserConfig } from 'vite-plus/test/config';
import { testGlobalSetup, testSetup } from '../vitest.ts';

/** The path of a setup beside this module, in the source or in the build. */
const setupFile = (name: string) =>
  fileURLToPath(new URL(`./${name}${extname(import.meta.filename)}`, import.meta.url));

/** How long a live check, or a hook of one, may take, in milliseconds. A tool's first start is slow. */
const TIME_LIMIT_MS = 60_000;

/**
 * What each run of live checks has, in Node or in a browser: a TMPDIR of the run's own, one worker, and
 * a limit on the memory of the whole run. Over the limit, the run stops and names the check.
 */
export const LIVE_RUN = {
  globalSetup: [...testGlobalSetup, setupFile('watch-run')],
  maxWorkers: 1,
  // oxlint-disable-next-line magicians/no-raised-timeouts -- a live check waits on a real tool
  testTimeout: TIME_LIMIT_MS,
  // oxlint-disable-next-line magicians/no-raised-timeouts -- a live check waits on a real tool
  hookTimeout: TIME_LIMIT_MS,
} satisfies ViteUserConfig['test'];

/**
 * The settings of live checks that run in Node: those of `LIVE_RUN`, and the end of each process that a
 * check leaves. The checks run one after another. `overrides` name the files, and win where they
 * differ.
 */
export function createLiveConfig(overrides: ViteUserConfig): ViteUserConfig {
  return mergeConfig(
    defineConfig({ test: { ...LIVE_RUN, setupFiles: [...testSetup, setupFile('end-started')] } }),
    overrides,
  );
}
