import { defineConfig } from 'vite-plus/test/config';
import { testGlobalSetup, testSetup } from './vitest/vitest.ts';

/**
 * The package's live checks, each a `*.live.ts` file in `live`. No test run reads them, and CI runs
 * none. `vp run live:check` runs them with the real Oxlint and Oxfmt, in temporary folders.
 */
export default defineConfig({
  test: {
    name: 'config',
    include: ['live/*.live.ts'],
    globalSetup: testGlobalSetup,
    setupFiles: testSetup,
    // Each check runs its tool in a hook, and a tool's first start after an install can take longer
    // than Vitest's default of 10 seconds.
    hookTimeout: 60_000,
  },
});
